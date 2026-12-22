import React from "react";

import Floor from "./index";
import {
    FLOOR_GRID_STRUCT_INDEX_PREFIX,
    ROOM_STATUS_PRESHOTGUNNED,
    ROOM_STATUS_SHOTGUNNED,
} from "../../constants";
import { getCredentials } from "../../../login/store";
import { Icon } from "../../../ui";

const LEGEND = [
    ["free", "Libre"],
    ["pending", "Pré-shotgun en cours"],
    ["taken", "Complet"],
    ["mine", "Ta chambre"],
];

// Beds left and the current user's room, for the summary above the floors
const getSummary = (floors, userInfo) => {
    const rooms = floors.flatMap((floor) => floor.rooms).filter((room) => room && room.seats > 0);
    const currentUser = Object.values(userInfo).find(
        (user) => user.username === getCredentials().login,
    );

    let freeSeats = 0;
    let totalSeats = 0;
    rooms.forEach((room) => {
        totalSeats += room.seats;
        if (room.status !== ROOM_STATUS_SHOTGUNNED && room.status !== ROOM_STATUS_PRESHOTGUNNED)
            freeSeats += room.seats;
    });

    const myRoom =
        currentUser && (currentUser.hasShotgun || currentUser.hasPreShotgun)
            ? rooms.find((room) => room._id === currentUser.room)
            : null;

    return { freeSeats, totalSeats, myRoom, hasShotgun: currentUser && currentUser.hasShotgun };
};

// With the filter on, only the rooms still up for grabs, and the user's own
const isShown = (room, myRoom) =>
    (room.status !== ROOM_STATUS_SHOTGUNNED && room.status !== ROOM_STATUS_PRESHOTGUNNED) ||
    (myRoom && room._id === myRoom._id);

class DisplayAllFloors extends React.Component {
    constructor() {
        super();
        this.state = { onlyFree: false };
    }

    render() {
        const { freeSeats, totalSeats, myRoom, hasShotgun } = getSummary(
            this.props.floors,
            this.props.userInfo,
        );
        const { onlyFree } = this.state;
        const floors = onlyFree
            ? this.props.floors.map((floor) => ({
                  ...floor,
                  rooms: floor.rooms.filter((room) => room && isShown(room, myRoom)),
              }))
            : this.props.floors;
        const nothingLeft =
            onlyFree && !floors.some((floor) => floor.rooms.some((room) => room.seats > 0));

        return (
            <div className="allFloors">
                <header className="shotgun-head">
                    <div>
                        <span className="kicker">Villa Les Genêts</span>
                        <h1 className="shotgun-head__title">Shotgun des chambres</h1>
                    </div>
                    <div className="shotgun-head__stats">
                        <span className="stat">
                            <strong>{freeSeats}</strong>
                            <span>places libres</span>
                        </span>
                        <span className="stat">
                            <strong>{totalSeats}</strong>
                            <span>places en tout</span>
                        </span>
                    </div>
                </header>

                {myRoom ? (
                    <p className={"shotgun-mine" + (hasShotgun ? " shotgun-mine--done" : "")}>
                        <Icon name={hasShotgun ? "sparkle" : "clock"} />
                        {hasShotgun ? (
                            <span>
                                Ton lit t’attend dans <b>{myRoom.name}</b>. Réjouis-toi !
                            </span>
                        ) : (
                            <span>
                                Tu as pré-shotgun <b>{myRoom.name}</b> : finalise vite ton shotgun !
                            </span>
                        )}
                    </p>
                ) : (
                    <p className="shotgun-hint">
                        <Icon name="info" />
                        <span>
                            Choisis une chambre, appuie sur <b>Shotgun!</b> puis indique qui dort
                            avec toi. Tu as 2 minutes pour finaliser.
                        </span>
                    </p>
                )}

                <div className="shotgun-tools">
                    <ul className="legend" aria-label="Légende">
                        {LEGEND.map(([tone, label]) => (
                            <li key={tone} className={"legend__item tone-" + tone}>
                                <span className="legend__dot" aria-hidden="true" />
                                {label}
                            </li>
                        ))}
                    </ul>
                    <button
                        type="button"
                        className={"filter-chip" + (onlyFree ? " is-on" : "")}
                        aria-pressed={onlyFree}
                        onClick={() => this.setState({ onlyFree: !onlyFree })}
                    >
                        <Icon name={onlyFree ? "check" : "bed"} size={16} />
                        Seulement les libres
                    </button>
                </div>

                {nothingLeft && (
                    <p className="shotgun-hint">
                        <Icon name="info" />
                        <span>
                            Plus aucune chambre libre pour l’instant. Garde l’œil ouvert : un
                            pré-shotgun non finalisé libère sa chambre au bout de 2 minutes.
                        </span>
                    </p>
                )}

                {floors.map((floor, index) => {
                    return (
                        <Floor
                            key={FLOOR_GRID_STRUCT_INDEX_PREFIX + index}
                            floorData={floor}
                            userInfo={this.props.userInfo}
                            createShotgunFunction={(event, room) =>
                                this.props.createShotgunFunction(event, room, floor)
                            }
                            addPersonsInShotgunFunction={this.props.addPersonsInShotgunFunction}
                            cancelShotgunFunction={this.props.cancelShotgunFunction}
                        />
                    );
                })}
            </div>
        );
    }
}

export default DisplayAllFloors;
