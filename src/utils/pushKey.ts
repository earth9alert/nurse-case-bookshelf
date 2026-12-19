/**
 * The app's public push key (VAPID). Public by design: phones subscribe with it, and only the
 * server's private key (VAPID_PRIVATE_KEY on Vercel) can send to those subscriptions.
 */
export const PUSH_PUBLIC_KEY = 'BGWECfY4zCotBktJNyoS3QK_h62obY3zgNjCC0v2m_Wlp1nWvU864tWTx4mR15pOLC_1UqtVKIioVXSezKun1tQ'

/** What a reminder carries to the phone */
export interface PushMessage {
  title: string
  body: string
  tag: string
  url: string
}
