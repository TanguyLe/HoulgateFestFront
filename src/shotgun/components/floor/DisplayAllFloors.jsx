import React from "react";

import Floor from "./index";
import {
    FLOOR_GRID_STRUCT_INDEX_PREFIX,
    ROOM_STATUS_PRESHOTGUNNED,
    ROOM_STATUS_READY,
} from "../../constants";
import { getCredentials } from "../../../login/store";
import { Callout } from "../../../ui";

// Where the user sleeps, at the top of the board: on a phone their card may be far below
const MyRoom = ({ rooms, userInfo }) => {
    const login = getCredentials().login;
    const me = Object.values(userInfo).find((user) => user.username === login);
    if (!me || !(me.hasShotgun || me.hasPreShotgun)) return null;

    const room = rooms.find((other) => other._id === me.room);
    if (!room) return null;

    const pending = room.status === ROOM_STATUS_PRESHOTGUNNED;
    const goToRoom = (event) => {
        const card = document.getElementById("room-" + room._id);
        if (!card) return;
        event.preventDefault();
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        const button = card.querySelector("button");
        if (button) button.focus({ preventScroll: true });
    };

    return (
        <div className="shotgun-mine">
            <Callout kind={pending ? "warning" : "success"} icon={pending ? "⏱️" : "🛌"}>
                {pending ? "Ta chambre t'attend : " : "Tu dors dans "}
                <a href={"#room-" + room._id} onClick={goToRoom}>
                    <b>{room.name}</b>
                </a>
                {pending ? ". Choisis vite qui dort avec toi pour finaliser ton shotgun !" : " 🎉"}
            </Callout>
        </div>
    );
};

const Legend = () => (
    <ul className="shotgun-legend" aria-label="Légende">
        <li>
            <span className="chip chip--free">Libre</span>
        </li>
        <li>
            <span className="chip chip--pending">Shotgun en cours</span>
        </li>
        <li>
            <span className="chip chip--taken">Complet</span>
        </li>
        <li>
            <span className="chip chip--mine">Ta chambre</span>
        </li>
    </ul>
);

class DisplayAllFloors extends React.Component {
    render() {
        const rooms = this.props.floors.flatMap((floor) =>
            floor.rooms.filter((room) => room && room.seats > 0),
        );
        const freeRooms = rooms.filter((room) => room.status === ROOM_STATUS_READY);
        const freeSeats = freeRooms.reduce((total, room) => total + room.seats, 0);

        return (
            <div className="shotgun-board">
                <MyRoom rooms={rooms} userInfo={this.props.userInfo} />
                <div className="shotgun-board__summary">
                    <span className="sticker sticker--mint" style={{ "--tilt": "-2deg" }}>
                        {freeRooms.length} pièce{freeRooms.length > 1 ? "s" : ""} libre
                        {freeRooms.length > 1 ? "s" : ""} · {freeSeats} places
                    </span>
                    <Legend />
                </div>
                <div className="allFloors">
                    {this.props.floors.map((floor, index) => {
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
            </div>
        );
    }
}

export default DisplayAllFloors;
