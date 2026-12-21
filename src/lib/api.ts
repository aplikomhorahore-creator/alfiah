import type {
  AdminOverviewResponse,
  AdminUser,
  BlockRecord,
  BookingPublic,
  BookingStatus,
  PublicStateResponse,
  Room,
} from './types';

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Terjadi kesalahan saat menghubungi server.');
  }
  return data;
}

export const api = {
  getPublicState(): Promise<PublicStateResponse> {
    return requestJson<PublicStateResponse>('/api/public/state');
  },

  lookupBooking(code: string): Promise<{ booking: BookingPublic }> {
    return requestJson<{ booking: BookingPublic }>(
      `/api/public/bookings/${encodeURIComponent(code.trim().toUpperCase())}`
    );
  },

  submitBooking(payload: {
    v: string;
    d: string;
    s: string;
    e: string;
    n: string;
    o: string;
    p: string;
    k: string;
  }): Promise<{ code: string; booking: BookingPublic }> {
    return requestJson<{ code: string; booking: BookingPublic }>('/api/public/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  setupPrimaryAdmin(payload: {
    name: string;
    email: string;
    password: string;
  }): Promise<{ token: string; admin: AdminUser }> {
    return requestJson<{ token: string; admin: AdminUser }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  loginAdmin(payload: {
    email: string;
    password: string;
  }): Promise<{ token: string; admin: AdminUser }> {
    return requestJson<{ token: string; admin: AdminUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logoutAdmin(token: string): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, token);
  },

  changePassword(
    token: string,
    payload: { currentPassword: string; newPassword: string }
  ): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>(
      '/api/auth/change-password',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },

  getAdminOverview(token: string): Promise<AdminOverviewResponse> {
    return requestJson<AdminOverviewResponse>('/api/admin/overview', {}, token);
  },

  updateBookingStatus(
    token: string,
    code: string,
    payload: { st: BookingStatus; note: string }
  ): Promise<{ booking: BookingPublic }> {
    return requestJson<{ booking: BookingPublic }>(
      `/api/admin/bookings/${encodeURIComponent(code)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    );
  },

  deleteBooking(token: string, code: string): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>(
      `/api/admin/bookings/${encodeURIComponent(code)}`,
      { method: 'DELETE' },
      token
    );
  },

  setBlock(
    token: string,
    payload: { v: string; d: string; open: boolean; why?: string }
  ): Promise<{ key: string; block: BlockRecord }> {
    return requestJson<{ key: string; block: BlockRecord }>(
      '/api/admin/blocks',
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    );
  },

  resetBlock(token: string, venueId: string, dateIso: string): Promise<{ ok: boolean }> {
    const qs = new URLSearchParams({ v: venueId, d: dateIso });
    return requestJson<{ ok: boolean }>(
      `/api/admin/blocks?${qs.toString()}`,
      { method: 'DELETE' },
      token
    );
  },

  addRoom(token: string, name: string): Promise<{ room: Room }> {
    return requestJson<{ room: Room }>(
      '/api/admin/rooms',
      { method: 'POST', body: JSON.stringify({ name }) },
      token
    );
  },

  deleteRoom(token: string, id: string): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>(
      `/api/admin/rooms/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    );
  },

  addSecondaryAdmin(
    token: string,
    payload: { name: string; email: string; password: string }
  ): Promise<{ admin: AdminUser }> {
    return requestJson<{ admin: AdminUser }>(
      '/api/admin/admins',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },

  resetSecondaryAdminPassword(
    token: string,
    adminId: string,
    password: string
  ): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>(
      `/api/admin/admins/${encodeURIComponent(adminId)}/password`,
      { method: 'PATCH', body: JSON.stringify({ password }) },
      token
    );
  },

  removeSecondaryAdmin(token: string, adminId: string): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>(
      `/api/admin/admins/${encodeURIComponent(adminId)}`,
      { method: 'DELETE' },
      token
    );
  },
};
