import { useSession } from "@/core/auth/session"
import { useParam } from "@/core/navigation/Routing"
import { EditProfileScreen } from "./edit-profile/screen"
import { MemberProfileScreen } from "./profile-screen"

/** `/members/$memberId`. */
export function MemberProfilePage() {
  return <MemberProfileScreen memberId={useParam("memberId")} />
}

/** `/me`: the signed-in member's own profile, read and cached like anyone else's. */
export function OwnProfilePage() {
  return <MemberProfileScreen memberId={useSession()?.user.id ?? ""} />
}

/** `/me/edit`. */
export function EditOwnProfilePage() {
  return <EditProfileScreen memberId={useSession()?.user.id ?? ""} />
}
