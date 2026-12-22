import { getCredentials, login } from "../../login/store";
import { REFRESH_LOGIN_URL } from "./constants";
import {
    genGetParams,
    genPostParams,
    genPutParams,
    genDeleteParams,
    getAuthUpdatedParams,
} from "./paramsFcts";
import { UNKNOWN_ERROR_MSG } from "../../labels";

// The refresh in progress: a refresh token can only be used once, so the calls getting a 401 at the
// same time (e.g. at the opening of the shotgun) all wait for the same refresh
let pendingRefresh = null;

const refreshTokens = () => {
    if (pendingRefresh) return pendingRefresh;

    let creds = getCredentials();
    let params = genPostParams({ refreshToken: creds.refreshToken });

    pendingRefresh = fetch(REFRESH_LOGIN_URL, params)
        .then((response) => {
            if (!response.ok)
                throw Error(
                    "Erreur lors du refresh de ton login, " +
                        "essaie de recharger la page et de te déconnecter/reconnecter.",
                );
            return response;
        })
        .then((response) => response.json())
        .then((jsonData) => {
            login(jsonData.username, jsonData.accessToken, jsonData.refreshToken);
        })
        .finally(() => {
            pendingRefresh = null;
        });

    return pendingRefresh;
};

export const refreshLogin = (showAlert = true) => {
    let promise = refreshTokens();

    if (showAlert) return promise.catch((error) => alert(UNKNOWN_ERROR_MSG + error));

    return promise;
};

export const autoRefreshFetch = (requestUrl, params, showAlert = true) => {
    const sentToken = getCredentials().accessToken;

    return fetch(requestUrl, params).then((response) => {
        if (!response.ok && response.status === 401) {
            // Already refreshed by another call meanwhile: just try again with the new token
            const refreshed =
                getCredentials().accessToken !== sentToken
                    ? Promise.resolve()
                    : refreshLogin(showAlert);

            return refreshed
                .then(() => {
                    params = getAuthUpdatedParams(params);
                })
                .then(() => fetch(requestUrl, params));
        } else return response;
    });
};

export const getCallApi = (endpoint, auth = true, showAlert = true) => {
    if (auth) return autoRefreshFetch(endpoint, genGetParams(auth), showAlert);

    return fetch(endpoint, genGetParams(auth));
};

export const postCallApi = (endpoint, body, auth = true, showAlert = true) => {
    if (auth) return autoRefreshFetch(endpoint, genPostParams(body, auth), showAlert);

    return fetch(endpoint, genPostParams(body, auth));
};

export const putCallApi = (endpoint, body, auth = true, showAlert = true) => {
    if (auth) return autoRefreshFetch(endpoint, genPutParams(body, auth), showAlert);

    return fetch(endpoint, genPutParams(body, auth));
};

export const deleteCallApi = (endpoint, body, auth = true, showAlert = true) => {
    if (auth) return autoRefreshFetch(endpoint, genDeleteParams(body, auth), showAlert);

    return fetch(endpoint, genDeleteParams(body, auth));
};
