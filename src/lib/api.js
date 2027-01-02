
import {
    supabase,
    supabaseUrl,
    supabasePublishableKey,
} from './supabase.js'

/**
 * Mengirim request ke Supabase REST API menggunakan access token
 * dari session pengguna yang sedang login.
 * RLS tetap diterapkan oleh Supabase berdasarkan token tersebut.
 */
async function apiRequest(resource, {
    method = 'GET',
    query = {},
    body,
    prefer,
} = {}) {
    const {
        data: { session },
        error: sessionError,
    } = await supabase.auth.getSession()

    if (sessionError) {
        throw new Error(
            sessionError.message || 'Gagal memeriksa sesi pengguna.'
        )
    }

    if (!session?.access_token) {
        throw new Error(
            'Sesi login tidak ditemukan. Silakan login kembali.'
        )
    }

    const url = new URL(`${supabaseUrl}/rest/v1/${resource}`)

    Object.entries(query).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
            url.searchParams.set(key, String(value))
        }
    })

    const headers = {
        apikey: supabasePublishableKey,
        Authorization: `Bearer ${session.access_token}`,
        Accept: 'application/json',
    }

    if (prefer) {
        headers.Prefer = prefer
    }

    let response

    if (method === 'GET') {
        response = await fetch(url.toString(), {
            method: 'GET',
            headers,
        })
    } else if (method === 'POST') {
        headers['Content-Type'] = 'application/json'

        response = await fetch(url.toString(), {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
        })
    } else if (method === 'PATCH') {
        headers['Content-Type'] = 'application/json'

        response = await fetch(url.toString(), {
            method: 'PATCH',
            headers,
            body: JSON.stringify(body),
        })
    } else {
        throw new Error(`Metode API tidak didukung: ${method}`)
    }

    const responseText = await response.text()

    let responseData = null

    if (responseText) {
        try {
            responseData = JSON.parse(responseText)
        } catch {
            responseData = responseText
        }
    }

    if (!response.ok) {
        const message =
            responseData?.message ||
            responseData?.details ||
            responseData?.hint ||
            `Request API gagal dengan status ${response.status}.`

        const error = new Error(message)
        error.status = response.status
        error.code = responseData?.code

        throw error
    }

    return responseData
}

export function apiGet(resource, query = {}) {
    return apiRequest(resource, {
        method: 'GET',
        query,
    })
}

export function apiPost(resource, body, query = {}) {
    return apiRequest(resource, {
        method: 'POST',
        query,
        body,
        prefer: 'return=representation',
    })
}

export function apiPatch(resource, body, query = {}) {
    return apiRequest(resource, {
        method: 'PATCH',
        query,
        body,
        prefer: 'return=representation',
    })
}
