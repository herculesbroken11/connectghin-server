/** Profile fields only the owner may receive. The app promises exact location is never shared. */
const PRIVATE_PROFILE_FIELDS = ['addressLine1', 'postalCode', 'locationLat', 'locationLng'] as const;

type PrivateProfileField = (typeof PRIVATE_PROFILE_FIELDS)[number];

/** Copy of a profile that is safe to return to other members. */
export function omitPrivateProfileFields<T extends object>(profile: T): Omit<T, PrivateProfileField> {
  const safe = { ...profile } as Record<string, unknown>;
  for (const field of PRIVATE_PROFILE_FIELDS) {
    delete safe[field];
  }
  return safe as Omit<T, PrivateProfileField>;
}

/** Same as {@link omitPrivateProfileFields}, for a user row that includes its profile. */
export function omitPrivateFieldsFromUser<T extends { profile: object | null }>(
  user: T,
): Omit<T, 'profile'> & { profile: Omit<NonNullable<T['profile']>, PrivateProfileField> | null } {
  const profile = user.profile as NonNullable<T['profile']> | null;
  return { ...user, profile: profile ? omitPrivateProfileFields(profile) : null };
}
