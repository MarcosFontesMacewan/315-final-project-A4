const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/, '');

export async function request(method, path, body) {
    let response;
    try {
        response = await fetch(`${API_BASE}/api${path}`, {
        method,
        credentials: 'include',
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        });
    }
    
    catch {
        return { ok: false, reason: 'Cannot reach the server. Check that the backend is running.' };
    }

    if (response.status === 204) return { ok: true };

    let data = {};
    try {
        data = await response.json();
    }
    
    catch {
        // Keep an empty response body from turning into a JSON parsing exception
    }

    if (!response.ok) {
        return {
            ok: false,
            reason: data.error || 'Something went wrong.',
            fields: data.fields,
            status: response.status,
        };
    }

    return { ok: true, ...data };
}