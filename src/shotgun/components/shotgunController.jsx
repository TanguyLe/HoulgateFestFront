import React from "react";
import { Loading, Notice } from "../../ui";

import DisplayAllFloors from "./floor/DisplayAllFloors";
import { getParisDatetimeFromAPI, objectMap } from "../../utils/miscFcts";
import { villaLesGenets } from "../villaLesGenetsDef";
import { USERS_ENDPOINT } from "../../constants";
import {
    ROOMS_ENDPOINT,
    SHOTGUN_ROOMS_ENDPOINT,
    getShotgunRoomUrl,
    ROOM_STATUS_LOADING,
    ROOM_STATUS_SHOTGUNNED,
    ROOM_STATUS_PRESHOTGUNNED,
    ROOM_STATUS_READY,
    PRESHOTGUN_TIMEOUT_MS,
} from "../constants";

import {
    deleteCallApi,
    getCallApi,
    postCallApi,
    putCallApi,
} from "../../utils/api/fetchMiddleware";
import { getCredentials } from "../../login/store";

const INTERVAL_DURATION = 15000;

class ShotgunContainer extends React.Component {
    constructor() {
        super();

        this.state = {
            villaLesGenets: {
                floors: villaLesGenets.floors.map((floor) => ({
                    ...floor,
                    rooms: floor.rooms.map((room) => ({ ...room, status: ROOM_STATUS_READY })),
                })),
            },
            loading: true,
            error: false,
            shotgunId: null,
            userInfo: {},
            roomsIndexed: {},
            // An error shown as a toast, instead of a blocking alert
            flash: null,
        };

        // A shotgun action in flight: a double click must not send it twice
        this.acting = false;

        // Server time minus client time, so the pre-shotgun expiries don't depend on the client's clock
        this.clockOffset = 0;

        this.addPersonsInShotgun = this.addPersonsInShotgun.bind(this);
        this.cancelShotgun = this.cancelShotgun.bind(this);
        this.createShotgun = this.createShotgun.bind(this);
        this.intervalFunction = this.intervalFunction.bind(this);
        this.updateState = this.updateState.bind(this);
        this.dismissFlash = this.dismissFlash.bind(this);
    }

    showFlash(text) {
        clearTimeout(this.flashTimeout);
        this.setState({ flash: text });
        this.flashTimeout = setTimeout(this.dismissFlash, 10000);
    }

    dismissFlash() {
        clearTimeout(this.flashTimeout);
        this.setState({ flash: null });
    }

    /*
     * Runs one shotgun action (create, complete, cancel) on a room: the room shows as loading
     * meanwhile, the actions are ignored while another one runs, and the rooms are refreshed after.
     */
    runAction(roomId, action) {
        if (this.acting) return;
        this.acting = true;

        this.updateState(
            [this.getRoomUpdater(roomId, { status: ROOM_STATUS_LOADING })],
            async () => {
                try {
                    await action();
                } catch {
                    this.showFlash(
                        "Le serveur ne répond pas : vérifie ta connexion internet et réessaie.",
                    );
                } finally {
                    this.acting = false;
                }
                try {
                    await this.intervalFunction();
                } catch {
                    // The next periodic refresh will try again
                }
            },
        );
    }

    getRoomUpdater(roomId, newRoom) {
        /**
         * Returns an updater for the roomsIndexed particularly to change one room.
         * It is an object to be used with the updateState method.
         */
        const currentRoom = this.state.roomsIndexed[roomId];
        return Object.assign({
            roomsIndexed: Object.assign(this.state.roomsIndexed, {
                [roomId]: Object.assign({}, currentRoom, newRoom),
            }),
        });
    }

    async getUsersUpdater() {
        /**
         * Returns an updater for the userInfo and eventually shotgunId.
         * It is an object up-to-date with the server to be used with the updateState method.
         */
        const usersApiCall = await getCallApi(USERS_ENDPOINT, true);
        const users = (await usersApiCall.json()).data;

        const currentUserUsername = getCredentials().login;

        const currentUser = users.find((user) => user.username === currentUserUsername);

        let userInfo = {};
        users.forEach((user) => (userInfo[user._id] = user));

        let res = { userInfo: userInfo };
        if (!currentUser.hasShotgun && !currentUser.hasPreShotgun) res.shotgunId = null;

        return res;
    }

    async getFloorsUpdater() {
        /**
         * Returns an updater for the roomsIndexed and status. The page is considered loaded when any of those is applied
         * to the state.
         * It is an object up-to-date with the server to be used with the updateState method.
         */
        const shotgunsApiCall = await getCallApi(SHOTGUN_ROOMS_ENDPOINT, true);
        const shotgunsList = (await shotgunsApiCall.json()).data;

        // Right now it doesn't seem straightforward, but getFloorsUpdater should be able to use getRoomUpdater a
        // way or another.
        const updateRoom = (room) => {
            let related_shotgun = shotgunsList.find((shotgun) => shotgun.room._id === room._id);
            if (!related_shotgun)
                return Object.assign({}, room, {
                    status: ROOM_STATUS_READY,
                    user: "",
                    preShotgunExpiry: null,
                });

            // The room's own createdAt overrides the shotgun's one below, so the expiry is computed first
            // and converted to the client's clock
            const preShotgunExpiry =
                related_shotgun.status === ROOM_STATUS_PRESHOTGUNNED
                    ? new Date(related_shotgun.createdAt).getTime() +
                      PRESHOTGUN_TIMEOUT_MS -
                      this.clockOffset
                    : null;
            return Object.assign({}, room, related_shotgun, related_shotgun.room, {
                preShotgunExpiry,
            });
        };

        return { roomsIndexed: objectMap(this.state.roomsIndexed, updateRoom), loading: false };
    }

    updateState(updaters, callback) {
        let nextState = {};

        updaters.forEach((val) => {
            nextState = Object.assign(nextState, val);
        });

        this.setState(nextState, callback);
    }

    shouldComponentUpdate(nextProps, nextState, _) {
        return (
            JSON.stringify(nextProps) !== JSON.stringify(this.props) ||
            JSON.stringify(nextState) !== JSON.stringify(this.state)
        );
    }

    async intervalFunction(callback) {
        // Not in parallel: both may refresh the login, and a refresh token can only be used once
        const floorsUpdater = await this.getFloorsUpdater();
        const usersUpdater = await this.getUsersUpdater();

        this.updateState([floorsUpdater, usersUpdater], callback);
    }

    async componentDidMount() {
        /**
         * Fetches the rooms' definition and the floors' definition, updates once with the eventual shotguns and
         * the user, and then start the time-outed refreshes.
         */
        const serverTimestamp = await getParisDatetimeFromAPI();
        if (typeof serverTimestamp === "number") this.clockOffset = serverTimestamp - Date.now();

        await getCallApi(ROOMS_ENDPOINT, true)
            .then(async (response) => {
                if (!response.ok) this.setState({ error: true, loading: false });
                else {
                    const rooms = (await response.json()).data;

                    const RoomFct = (room) => {
                        const roomName = room.name;

                        const roomId = rooms.find((room) => room.text === roomName)._id;
                        roomsIndexed[roomId] = Object.assign(roomsIndexed[roomId], room);

                        return roomId;
                    };

                    const floorFct = (floor) => {
                        return Object.assign(floor, { rooms: floor.rooms.map(RoomFct) });
                    };

                    let roomsIndexed = rooms.reduce(
                        (acc, room) => ({ ...acc, [room._id]: room }),
                        {},
                    );

                    this.updateState(
                        [
                            {
                                villaLesGenets: Object.assign(this.state.villaLesGenets, {
                                    floors: this.state.villaLesGenets.floors.map(floorFct),
                                }),
                                roomsIndexed: roomsIndexed,
                            },
                        ],
                        () =>
                            this.intervalFunction(() => {
                                this.refrechInterval = setInterval(
                                    this.intervalFunction,
                                    INTERVAL_DURATION,
                                );
                            }),
                    );
                }
            })
            // Network down: say it rather than loading forever
            .catch(() => this.setState({ error: true, loading: false }));
    }

    componentWillUnmount() {
        clearInterval(this.refrechInterval);
        clearTimeout(this.flashTimeout);
    }

    createShotgun(event, roomId) {
        this.runAction(roomId, async () => {
            // Trying to shotgun it
            const shotgunServerUpdate = await postCallApi(
                getShotgunRoomUrl(roomId),
                { roomId: roomId },
                true,
            );

            if (shotgunServerUpdate.status === 200) {
                ////// preShotgunConfirmed /////////////////////////////////////////
                const shotgunResult = await shotgunServerUpdate.json();
                const usersUpdater = await this.getUsersUpdater();

                const roomUpdater = this.getRoomUpdater(roomId, {
                    status: ROOM_STATUS_PRESHOTGUNNED,
                });

                // And update the shotgunId, the users and the room
                this.updateState([
                    { shotgunId: shotgunResult.data._id, flash: null },
                    usersUpdater,
                    roomUpdater,
                ]);
            } else {
                ////// preShotgun denied //////////////////////////////////////////
                // The shotgun was denied, several possible reasons, may need to elaborate in the future.
                this.showFlash("Cette pièce n'est plus disponible, ou tu as déjà shotgun.");
            }
        });
    }

    addPersonsInShotgun(roomId, roommatesIds = []) {
        const shotgunId = this.state.shotgunId;

        this.runAction(roomId, async () => {
            // Trying to complete the shotgun
            const addUserToShotgun = await putCallApi(
                getShotgunRoomUrl(roomId),
                { roomId: roomId, roommates: roommatesIds, shotgunId },
                true,
            );

            if (addUserToShotgun.status === 200) {
                const roomUpdater = this.getRoomUpdater(roomId, { status: ROOM_STATUS_SHOTGUNNED });
                const usersUpdater = await this.getUsersUpdater();

                // Updating the users and the room.
                this.updateState([usersUpdater, roomUpdater, { flash: null }]);
            } else {
                // The shotgun was denied, several possible reasons, may need to elaborate in the future.
                this.showFlash(
                    "Trop tard ! Cette pièce est soit déjà shotgun, soit toi ou un de " +
                        "tes camarades est déjà inscrit dans une pièce.",
                );
            }
        });
    }

    cancelShotgun(roomId) {
        this.runAction(roomId, async () => {
            // Deletes the shotgun, or the pre-shotgun, and frees the room and everyone in it
            const cancelShotgun = await deleteCallApi(getShotgunRoomUrl(roomId), {}, true);

            if (cancelShotgun.status === 200) this.updateState([{ shotgunId: null }]);
            else this.showFlash("L'annulation a échoué, recharge la page et réessaie.");
        });
    }

    getFloorsToRender() {
        const replaceRoom = (roomId) => {
            return this.state.roomsIndexed[roomId];
        };

        const replaceFloor = (floor) => {
            return Object.assign({}, floor, { rooms: floor.rooms.map(replaceRoom) });
        };

        return this.state.villaLesGenets.floors.map(replaceFloor);
    }

    render() {
        if (this.state.loading) return <Loading>Chargement des pièces...</Loading>;

        if (this.state.error)
            return (
                <Notice kind="error">
                    Erreur de chargement des pièces, tu n'aurais pas dû voir ça. Vérifie ta
                    connexion internet et recharge la page.
                </Notice>
            );

        return (
            <>
                <DisplayAllFloors
                    floors={this.getFloorsToRender()}
                    userInfo={this.state.userInfo}
                    createShotgunFunction={this.createShotgun}
                    addPersonsInShotgunFunction={this.addPersonsInShotgun}
                    cancelShotgunFunction={this.cancelShotgun}
                />
                <div className="shotgun-toast" aria-live="assertive">
                    {this.state.flash && (
                        <Notice kind="error" onDismiss={this.dismissFlash}>
                            {this.state.flash}
                        </Notice>
                    )}
                </div>
            </>
        );
    }
}

export default ShotgunContainer;
