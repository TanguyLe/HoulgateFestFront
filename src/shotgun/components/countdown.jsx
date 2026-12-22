import React from "react";

export default class Countdown extends React.Component {
    constructor(props) {
        super(props);

        // We store the target date and the current date and compute the current date ourselves not to rely on the
        // client's date. The currentDatetime from the upper component is actually a correctDate from an API
        this.state = {
            currentDatetime: props.currentDatetime,
            timeLeft: Countdown.calculateCountdown(props.targetDatetime, props.currentDatetime),
        };
    }

    componentDidMount() {
        // The server time given at mount, moved forward by the time elapsed on the client since then:
        // counting the interval ticks instead would lag behind when the browser throttles the timers
        // (background tab, phone screen locked), and open the shotgun late
        const mountedAt = Date.now();
        const serverStart = new Date(this.props.currentDatetime).getTime();

        this.interval = setInterval(() => {
            const nextCurrentDatetime = new Date(serverStart + Date.now() - mountedAt);
            const timeLeft = Countdown.calculateCountdown(
                this.props.targetDatetime,
                nextCurrentDatetime,
            );
            if (!timeLeft) this.stop();
            else if (JSON.stringify(timeLeft) !== JSON.stringify(this.state.timeLeft))
                this.setState({ currentDatetime: nextCurrentDatetime, timeLeft: timeLeft });
        }, 250);
    }

    componentWillUnmount() {
        // only the end of the countdown calls onTime: calling it here too made the homepage loop
        // (onTime re-renders it with a new key, which unmounts this countdown, which calls onTime...)
        clearInterval(this.interval);
    }

    static calculateCountdown(targetDatetime, currentDatetime) {
        let diff = (targetDatetime - currentDatetime) / 1000;

        // clear countdown when date is reached
        if (diff <= 0) return false;

        const timeLeft = {
            years: 0,
            days: 0,
            hours: 0,
            min: 0,
            sec: 0,
        };

        if (diff >= 365.25 * 86400) {
            // 365.25 * 24 * 60 * 60
            timeLeft.years = Math.floor(diff / (365.25 * 86400));
            diff -= timeLeft.years * 365.25 * 86400;
        }
        if (diff >= 86400) {
            // 24 * 60 * 60
            timeLeft.days = Math.floor(diff / 86400);
            diff -= timeLeft.days * 86400;
        }
        if (diff >= 3600) {
            // 60 * 60
            timeLeft.hours = Math.floor(diff / 3600);
            diff -= timeLeft.hours * 3600;
        }
        if (diff >= 60) {
            timeLeft.min = Math.floor(diff / 60);
            diff -= timeLeft.min * 60;
        }
        timeLeft.sec = Math.round(diff);

        return timeLeft;
    }

    stop() {
        clearInterval(this.interval);
        if (this.props.onTime) this.props.onTime();
    }

    addLeadingZeros(value) {
        value = String(value);

        while (value.length < 2) {
            value = "0" + value;
        }

        return value;
    }

    render() {
        const countDown = this.state.timeLeft || { days: 0, hours: 0, min: 0, sec: 0 };
        const cells = [
            [countDown.days, countDown.days === 1 ? "Jour" : "Jours"],
            [countDown.hours, countDown.hours === 1 ? "Heure" : "Heures"],
            [countDown.min, countDown.min === 1 ? "Minute" : "Minutes"],
            [countDown.sec, countDown.sec === 1 ? "Seconde" : "Secondes"],
        ];

        return (
            <div
                className={"countdown" + (this.props.small ? " countdown--small" : "")}
                role="timer"
                aria-label={this.props.label}
            >
                {cells.map(([value, unit]) => (
                    <span className="countdown__cell" key={unit}>
                        <strong className="countdown__value">{this.addLeadingZeros(value)}</strong>
                        <span className="countdown__unit">{unit}</span>
                    </span>
                ))}
            </div>
        );
    }
}
