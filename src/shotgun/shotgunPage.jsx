import React from "react";

import { PRESHOTGUN_TIMEOUT_MS } from "./constants";
import { getParisDatetimeFromAPI } from "../utils/miscFcts";
import Countdown from "./components/countdown";
import ShotgunController from "./components/shotgunController";

import { loadCurrentEdition } from "../editions/currentEdition";
import { Callout, Loading } from "../ui";
import { formatDateTime } from "../editions/phase";
import "./shotgun.css";

const ShotgunHeader = ({ children }) => (
    <header className="page-header shotgun-header">
        <span className="sticker sticker--yellow" style={{ "--tilt": "-3deg" }}>
            Villa Les Genêts
        </span>
        <h1>
            Shotgun des chambres{" "}
            <span className="emoji" aria-hidden="true">
                🛏️
            </span>
        </h1>
        {children}
    </header>
);

class ShotgunPage extends React.Component {
    constructor() {
        super();

        this.state = { loading: true, currentDatetime: null };

        this.updateActualDate = this.updateActualDate.bind(this);
    }

    updateActualDate() {
        this.setState({ loading: true }, () =>
            getParisDatetimeFromAPI().then((date) =>
                this.setState({
                    loading: false,
                    currentDatetime: date,
                }),
            ),
        );
    }

    async componentDidMount() {
        let edition;
        try {
            // Shared with the session check of the top bar: a refresh token can only be used once
            edition = await loadCurrentEdition({ fresh: true });
        } catch {
            return this.setState({ loading: false, error: true });
        }

        if (!edition) return this.setState({ loading: false, targetDatetime: null });

        const parisDatetimeFromApi = await getParisDatetimeFromAPI();
        this.setState({
            loading: false,
            currentDatetime: new Date(parisDatetimeFromApi),
            targetDatetime: new Date(edition.shotgunDate),
        });
    }

    renderContent() {
        if (this.state.loading) return <Loading emoji="⏰">Vérification de l'heure...</Loading>;

        // This is set within webpack
        if (process.env.HAS_STARTED) return <ShotgunController />;

        if (this.state.error)
            return (
                <Callout kind="error">
                    Impossible de savoir quand ouvre le shotgun. Vérifie ta connexion internet et
                    recharge la page.
                </Callout>
            );

        if (this.state.targetDatetime === null)
            return (
                <Callout kind="info" icon="🗓️">
                    La date de shotgun n'a pas encore été définie cette année. Reviens plus tard !
                </Callout>
            );

        if (this.state.currentDatetime < this.state.targetDatetime)
            return (
                <section className="card shotgun-wait">
                    <div className="shotgun-wait__emoji emoji" aria-hidden="true">
                        🏁
                    </div>
                    <h2 key="countdown-title" className="shotgun-wait__title">
                        Ouverture du Shotgun des chambres:
                    </h2>
                    <p className="muted">{formatDateTime(this.state.targetDatetime)}</p>
                    <Countdown
                        onTime={this.updateActualDate}
                        key="countdown-component"
                        label="Ouverture du shotgun dans"
                        targetDatetime={this.state.targetDatetime}
                        currentDatetime={this.state.currentDatetime}
                    />
                    <p className="small muted shotgun-wait__tip">
                        La page s'ouvrira toute seule à l'heure pile. Garde-la ouverte et que le
                        plus rapide gagne !
                    </p>
                </section>
            );

        return <ShotgunController />;
    }

    render() {
        return (
            <div className="shotgun-page">
                <ShotgunHeader>
                    <p>
                        Réserve ton lit, puis choisis qui dort avec toi. Une chambre pré-shotgun
                        doit être finalisée dans les {PRESHOTGUN_TIMEOUT_MS / 60000} minutes, sinon
                        elle est libérée !
                    </p>
                </ShotgunHeader>
                {this.renderContent()}
            </div>
        );
    }
}

export default ShotgunPage;
