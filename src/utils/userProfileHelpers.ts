/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * دوال نقية لمطابقة نشاط المستخدم الشخصي وتحديد البوابات المفعّلة في ملف الحساب الشخصي
 */

export interface UserIdentityScope {
  id: string;
  email?: string | null;
  phone?: string | null;
  full_name?: string | null;
}

export interface EnabledProfilePortals {
  requests: boolean;
  donations: boolean;
  volunteers: boolean;
}

export function normalizeEmailForMatch(email?: string | null): string {
  return String(email || '').trim().toLowerCase();
}

export function normalizePhoneForMatch(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D+/g, '');
  if (!digits) return '';
  // تطبيع الأرقام اليمنية والدولية بالمقارنة عبر آخر 9 أرقام عند توفرها
  if (digits.length >= 9) {
    return digits.slice(-9);
  }
  return digits.length >= 7 ? digits : '';
}

export function matchesUserIdentityFields(
  candidate: {
    userId?: string | null;
    email?: string | null;
    phone?: string | null;
  },
  user: UserIdentityScope
): boolean {
  if (!user || !user.id) return false;
  if (candidate.userId && String(candidate.userId).trim() === String(user.id).trim()) {
    return true;
  }
  const userEmail = normalizeEmailForMatch(user.email);
  const rowEmail = normalizeEmailForMatch(candidate.email);
  if (userEmail && rowEmail && userEmail === rowEmail) {
    return true;
  }
  const userPhone = normalizePhoneForMatch(user.phone);
  const rowPhone = normalizePhoneForMatch(candidate.phone);
  if (userPhone && rowPhone && userPhone === rowPhone) {
    return true;
  }
  return false;
}

export function resolveEnabledProfilePortals(
  settingsValue?: Record<string, any> | null,
  headerMenuItems?: Array<{ url?: string; is_active?: boolean }> | null
): EnabledProfilePortals {
  const val = settingsValue && typeof settingsValue === 'object' ? settingsValue : {};
  const menuItems = Array.isArray(headerMenuItems) ? headerMenuItems : [];

  const isMenuUrlExplicitlyDisabled = (targetPaths: string[]): boolean => {
    const matched = menuItems.filter((item) =>
      targetPaths.some((p) => String(item?.url || '').trim() === p)
    );
    if (matched.length === 0) return false;
    return matched.every((item) => item?.is_active === false);
  };

  const requestsEnabled =
    val.show_response_portal !== false &&
    val.show_response_section !== false &&
    !isMenuUrlExplicitlyDisabled(['/response', '/response-portal']);

  const donationsEnabled =
    val.show_donations_portal !== false &&
    !(val.show_campaigns_bar === false && val.show_impact_summary === false) &&
    !isMenuUrlExplicitlyDisabled(['/impact', '/donations-impact']);

  const volunteersEnabled =
    val.show_volunteers_portal !== false &&
    val.show_volunteering_section !== false &&
    !isMenuUrlExplicitlyDisabled(['/volunteers', '/volunteer-opportunities']);

  return {
    requests: requestsEnabled,
    donations: donationsEnabled,
    volunteers: volunteersEnabled,
  };
}

export function filterUserActivityPayload(
  raw: {
    serviceRequests?: any[];
    volunteerApplications?: any[];
    donations?: any[];
    volunteerProfiles?: any[];
    volunteerCertificates?: any[];
    volunteerHours?: any[];
    volunteerPoints?: any[];
    volunteerOpportunities?: any[];
  },
  user: UserIdentityScope
) {
  const oppTitleMap = new Map<string, string>();
  for (const opp of raw.volunteerOpportunities || []) {
    if (opp?.id && opp?.title) {
      oppTitleMap.set(String(opp.id), String(opp.title));
    }
  }

  const serviceRequests = (raw.serviceRequests || []).filter((r) =>
    matchesUserIdentityFields(
      {
        userId: r?.user_id,
        email: r?.applicant_email,
        phone: r?.applicant_phone,
      },
      user
    )
  );

  const volunteerApplications = (raw.volunteerApplications || [])
    .filter((app) =>
      matchesUserIdentityFields(
        {
          userId: app?.user_id,
          email: app?.volunteer_email,
          phone: app?.volunteer_phone,
        },
        user
      )
    )
    .map((app) => ({
      ...app,
      opportunity_title:
        app?.opportunity_title ||
        (app?.opportunity_id ? oppTitleMap.get(String(app.opportunity_id)) : '') ||
        'فرصة تطوعية',
    }));

  const donations = (raw.donations || []).filter(
    (d) =>
      !d?.deleted_at &&
      matchesUserIdentityFields(
        {
          userId: d?.donor_id || d?.user_id,
          email: d?.donor_email,
          phone: d?.donor_phone,
        },
        user
      )
  );

  const matchingProfiles = (raw.volunteerProfiles || []).filter((p) =>
    matchesUserIdentityFields(
      {
        userId: p?.id,
        email: p?.email,
        phone: p?.phone,
      },
      user
    )
  );

  const matchingVolunteerIds = new Set<string>([String(user.id)]);
  for (const p of matchingProfiles) {
    if (p?.id) matchingVolunteerIds.add(String(p.id));
  }

  const userAppCertKeys = new Set<string>();
  const userNameNorm = String(user.full_name || '').trim().toLowerCase();
  for (const app of volunteerApplications) {
    const appVolName = String(app?.volunteer_name || '').trim().toLowerCase();
    if (app?.opportunity_id && appVolName) {
      userAppCertKeys.add(`${String(app.opportunity_id)}::${appVolName}`);
    }
    if (app?.opportunity_id && userNameNorm) {
      userAppCertKeys.add(`${String(app.opportunity_id)}::${userNameNorm}`);
    }
  }

  const volunteerCertificates = (raw.volunteerCertificates || []).filter((c) => {
    if (c?.volunteer_id && matchingVolunteerIds.has(String(c.volunteer_id))) return true;
    const cOpp = String(c?.opportunity_id || '').trim();
    const cName = String(c?.volunteer_name || '').trim().toLowerCase();
    if (cOpp && cName && userAppCertKeys.has(`${cOpp}::${cName}`)) return true;
    return false;
  });

  const volunteerHours = (raw.volunteerHours || []).filter(
    (h) => h?.volunteer_id && matchingVolunteerIds.has(String(h.volunteer_id))
  );

  const volunteerPoints = (raw.volunteerPoints || []).filter(
    (pt) => pt?.volunteer_id && matchingVolunteerIds.has(String(pt.volunteer_id))
  );

  const profileHoursSum = matchingProfiles.reduce(
    (sum, p) => sum + (Number(p?.accumulated_hours) || 0),
    0
  );
  const loggedHoursSum = volunteerHours.reduce(
    (sum, h) => sum + (Number(h?.hours_logged) || 0),
    0
  );
  const certHoursSum = volunteerCertificates.reduce(
    (sum, c) => sum + (Number(c?.total_hours) || 0),
    0
  );
  const totalHours = Math.max(profileHoursSum, loggedHoursSum, certHoursSum);

  const profilePointsSum = matchingProfiles.reduce(
    (sum, p) => sum + (Number(p?.accumulated_points) || 0),
    0
  );
  const ledgerPointsSum = volunteerPoints.reduce(
    (sum, pt) => sum + (Number(pt?.points) || 0),
    0
  );
  const totalPoints = Math.max(profilePointsSum, ledgerPointsSum);

  return {
    serviceRequests,
    volunteerApplications,
    donations,
    volunteerCertificates,
    volunteerHours,
    volunteerPoints,
    totalHours,
    totalPoints,
  };
}
