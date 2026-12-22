import { useEffect, useState } from "react";

import { EDITIONS_ENDPOINT } from "../shotgun/constants";
import { getCallApi } from "../utils/api/fetchMiddleware";
import { getCredentials, register, unregister } from "../login/store";

/*
 * The current edition ({ year, weekendDate, shotgunDate, ... }), shared by the whole site.
 * The API only answers to logged in users: logged out, the edition stays unknown (null).
 *
 * WhoAmI checks the stored session with this very call when the site loads, the other
 * components then reuse its answer instead of racing it (a refresh token can only be used once).
 */

const CURRENT_EDITION_URL = EDITIONS_ENDPOINT + "?current=true";

// The request of the current edition: resolves with it (null when there's none this year), rejects
// when it failed (API down, session expired...), in which case it is requested again next time
let editionRequest = null;
let editionFailed = false;
let editionSettled = false;
// The user the edition was requested for, to request it again for another one
let editionFor = null;
let listeners = [];

const notify = (edition) => listeners.forEach((listener) => listener(edition));

// Calls the API and returns the raw call: it rejects only when the login couldn't be refreshed
export const requestCurrentEdition = () => {
    const call = getCallApi(CURRENT_EDITION_URL, true, false);

    editionFor = getCredentials().login;
    editionFailed = false;
    editionSettled = false;
    const request = call
        .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
        .then((json) => (json && json.data) || null);
    editionRequest = request;
    request
        .finally(() => {
            if (editionRequest === request) editionSettled = true;
        })
        .catch(() => {});
    request.then(notify, () => {
        if (editionRequest === request) editionFailed = true;
        notify(null);
    });

    return call;
};

// Resolves with the current edition or null when there's none, rejects when it can't be known.
// Shared by the whole site: a single call even when several components need it at once.
// `fresh` asks the API again unless a call is still pending (e.g. a page needing up-to-date dates).
export const loadCurrentEdition = ({ fresh = false } = {}) => {
    const login = getCredentials().login;
    const reusable = !editionFailed && !(fresh && editionSettled);

    if (editionRequest && reusable && (!login || login === editionFor)) return editionRequest;
    if (!login) return Promise.resolve(null);

    // Not reached when the session check of WhoAmI is pending: it has set editionRequest already
    requestCurrentEdition().catch(() => {});
    return editionRequest;
};

// Resolves with the current edition, or null when it's unknown
export const getCurrentEdition = () => loadCurrentEdition().catch(() => null);

const onCurrentEdition = (listener) => {
    listeners.push(listener);
    return () => (listeners = listeners.filter((other) => other !== listener));
};

// React hook: { loading, edition }, requested again when someone logs in
export const useCurrentEdition = () => {
    const [state, setState] = useState({ loading: true, edition: null });

    useEffect(() => {
        let alive = true;
        const set = (edition) => alive && setState({ loading: false, edition });

        // The session check of WhoAmI may not have started yet: wait for its answer then
        const sessionPending =
            window.localStorage.getItem("session") === "true" &&
            !getCredentials().login &&
            !editionRequest;
        if (!sessionPending) getCurrentEdition().then(set);

        const stopListening = onCurrentEdition(set);
        const onLogin = (creds) => {
            if (creds.login) getCurrentEdition().then(set);
        };
        register(onLogin);

        // Without any answer after a while (failed session check...), stop waiting
        const timeout = setTimeout(
            () => alive && setState((current) => ({ ...current, loading: false })),
            4000,
        );

        return () => {
            alive = false;
            stopListening();
            unregister(onLogin);
            clearTimeout(timeout);
        };
    }, []);

    return state;
};
