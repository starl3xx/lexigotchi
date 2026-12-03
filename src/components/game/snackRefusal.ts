/**
 * What the game says when the day's free wake was refused and the wake goes ahead paid
 * (POST /api/care/free-snack; decisions.md #119: the first word a profile wakes each day is free only
 * with a linked account or a Coinbase-verified wallet, as the free letters are). Said once a session,
 * so Wake all and a run of single wakes don't repeat it. Null says nothing: the profile already had
 * today's, the free wake is switched off, or a hiccup, where the wake is simply paid as before.
 */
export function snackRefusalLine(code: string | undefined): string | null {
  switch (code) {
    case "verification_required":
    case "farcaster_wallet_unverified":
      return "The first word you wake each day is free once your profile has a linked account or a Coinbase-verified wallet. Open your profile to link one";
    case "x_too_young":
      return "Your X account makes the first word you wake each day free once it’s 90 days old";
    case "verification_unavailable":
      return "Can’t check your verification right now, so waking isn’t free this time";
    default:
      return null;
  }
}
