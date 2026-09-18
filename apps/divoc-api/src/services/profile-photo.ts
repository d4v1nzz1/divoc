// A linked account is authoritative even when its photo was explicitly removed.
// Legacy photos are used only for driver records without an access account.
export const driverPhotoSelect = {
  profilePhoto: true,
  userAccount: { select: { profilePhoto: true } },
} as const

export function withTalentPhoto<T extends {
  profilePhoto: string | null
  userAccount: { profilePhoto: string | null } | null
}>(driver: T): Omit<T, 'userAccount'> {
  const { userAccount, ...record } = driver
  return { ...record, profilePhoto: userAccount ? userAccount.profilePhoto : record.profilePhoto }
}
