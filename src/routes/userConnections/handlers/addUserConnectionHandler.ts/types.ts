export interface ConnectionTokenResult {
  token: string,
  refreshToken: string,
  userId: string,
  expiresIn: number,
  displayName: string,
  profileImageUrl: string
}
