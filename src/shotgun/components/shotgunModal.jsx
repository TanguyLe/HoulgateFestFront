import React from "react";

import BedsMultipleDropdown from "./bedsMultipleDropdown";
import PreShotgunTimer from "./preShotgunTimer";
import { ROOM_STATUS_LOADING, ROOM_STATUS_READY } from "../constants";
import { AvatarStack, Callout, Confetti, Loading, Modal } from "../../ui";

// The colors of the room's button, named after the former Semantic UI ones
const BUTTON_CLASSES = {
    blue: "btn--primary",
    green: "btn--success",
    red: "btn--danger",
    orange: "btn--pending",
    grey: "",
};

export default class ShotgunPortal extends React.Component {
    constructor() {
        super();

        this.state = {
            open: false,
            confirmingCancel: false,
        };

        this.handleClose = this.handleClose.bind(this);
        this.handleOpen = this.handleOpen.bind(this);
        this.getMessage = this.getMessage.bind(this);
    }

    handleOpen() {
        this.setState({ open: true });
    }

    handleClose() {
        this.setState({ open: false, confirmingCancel: false });
    }

    componentDidUpdate() {
        // The room was lost (taken by someone else...): don't reopen the dialog if it frees up later
        if (this.state.open && this.props.disabled && this.props.status !== ROOM_STATUS_LOADING)
            this.handleClose();
    }

    // For the owner of a pre-shotgunned or shotgunned room. Confirmed in place, within the dialog.
    getCancelButtons(status) {
        if (!this.props.cancelShotgunFunction) return "";
        if (status !== "attributingBeds" && status !== "shotgunSuccessful") return "";

        const what = status === "attributingBeds" ? "pré-shotgun" : "shotgun";

        if (!this.state.confirmingCancel)
            return (
                <div className="shotgun-sheet__cancel">
                    <button
                        type="button"
                        className="btn btn--sm btn--soft-danger"
                        onClick={() => this.setState({ confirmingCancel: true })}
                    >
                        {"Annuler mon " + what}
                    </button>
                </div>
            );

        return (
            <div className="shotgun-sheet__cancel">
                <Callout kind="warning" icon="🤔" title="Sûr·e de toi ?">
                    <p>
                        La chambre et toutes ses personnes seront libérées, et n'importe qui pourra
                        la shotgun. Personne n'est prévenu par email.
                    </p>
                    <div className="row">
                        <button
                            type="button"
                            className="btn btn--sm btn--danger"
                            onClick={() => {
                                this.handleClose();
                                this.props.cancelShotgunFunction();
                            }}
                        >
                            {"Oui, annuler mon " + what}
                        </button>
                        <button
                            type="button"
                            className="btn btn--sm"
                            onClick={() => this.setState({ confirmingCancel: false })}
                        >
                            Non
                        </button>
                    </div>
                </Callout>
            </div>
        );
    }

    getMessage(status) {
        switch (status) {
            case "loading":
                return <Loading emoji="🏃">Shotgun en cours...</Loading>;
            case "attributingBeds":
                return (
                    <>
                        {this.props.preShotgunExpiry && (
                            <PreShotgunTimer
                                expiry={this.props.preShotgunExpiry}
                                label="Il te reste"
                            />
                        )}
                        <BedsMultipleDropdown
                            numberOfBeds={this.props.seats}
                            availablePersons={this.props.availablePersons}
                            onSubmit={this.props.addPersonsInShotgunFunction}
                        />
                    </>
                );
            case "shotgunSuccessful":
                return (
                    <div className="shotgun-success">
                        <Confetti />
                        <div className="shotgun-success__badge emoji" aria-hidden="true">
                            🎉
                        </div>
                        <p className="shotgun-success__title">Shotgun réussi !</p>
                        {this.props.occupants && this.props.occupants.length > 0 && (
                            <div className="shotgun-success__people">
                                <div aria-hidden="true">
                                    <AvatarStack names={this.props.occupants} />
                                </div>
                                <span className="small">{this.props.occupants.join(", ")}</span>
                            </div>
                        )}
                        <p>
                            Félicitations, ton nom est gravé dans le marbre de ce site ! Tu es
                            maintenant responsable si quelqu'un veut échanger :)
                        </p>
                        <p className="small muted">
                            Si c'est une erreur, la personne qui a shotgun la chambre peut
                            l'annuler. Mais sache que c'est pas malin !
                        </p>
                    </div>
                );
            case "shotgunFailed":
                return (
                    <Callout kind="error">
                        Ton shotgun a échoué :/ Dépêche-toi de tenter une autre chambre!
                    </Callout>
                );
        }
        // Nothing to do here anymore (e.g. the shotgun was denied)
        return (
            <div className="row">
                <button type="button" className="btn" onClick={this.handleClose}>
                    Retour aux chambres
                </button>
            </div>
        );
    }

    render() {
        const { status, disabled } = this.props;
        const directShotgun = status === ROOM_STATUS_READY;
        // Kept open while the room loads, so the shotgun in progress shows in the dialog
        const open = this.state.open && (!disabled || status === ROOM_STATUS_LOADING);

        return (
            <>
                {disabled && status !== ROOM_STATUS_LOADING ? (
                    // Nothing to do with this room: at most a quiet label rather than a dead button
                    this.props.content && <p className="room-card__status">{this.props.content}</p>
                ) : (
                    <button
                        type="button"
                        className={
                            "btn btn--block room-card__action " +
                            (BUTTON_CLASSES[this.props.buttonType] || "")
                        }
                        disabled={disabled || this.state.open}
                        onClick={(...args) => {
                            if (directShotgun) this.props.createShotgunFunction(...args);
                            this.handleOpen();
                        }}
                    >
                        {this.props.content}
                    </button>
                )}
                {open && (
                    <Modal
                        title={
                            <>
                                {this.props.name}{" "}
                                <span className="chip chip--plain">{this.props.seats} places</span>
                            </>
                        }
                        onClose={this.handleClose}
                    >
                        <div className="shotgun-sheet">
                            {this.getMessage(status)}
                            {this.getCancelButtons(status)}
                        </div>
                    </Modal>
                )}
            </>
        );
    }
}
