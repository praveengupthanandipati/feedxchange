import { useMemo } from "react";
import { getProfileId, isBusinessRole } from "../../../../core/auth/session";
import { useAuth } from "../../../../core/auth/AuthContext";
import { useGetDashboardProfilesQuery } from "../../../../core/store/businessDashboardApi";

export interface BusinessScope {
  /** True for a business user (business.admin / manager / operator); false for feedXchange staff, who see every business. */
  limited: boolean;
  /** Still working out which businesses a business user may see. */
  loading: boolean;
  /** Whether the business may be shown (always true when not limited). */
  allows: (profileId: number) => boolean;
}

/**
 * Which businesses the Business Owners screens may show. feedXchange staff see every business; a business user only their own
 * business and the businesses linked under it (GET /api/BusinessDashboard/GetProfiles, the list the contract screens' Business
 * filter uses). Without access to that list, only their own profile from the login is shown.
 * The API does not limit the business directory yet, so this keeps other companies' details off the screen meanwhile.
 */
export function useBusinessScope(): BusinessScope {
  const { userId } = useAuth(); // re-read the role and profile when a different user signs in
  const limited = useMemo(() => isBusinessRole(), [userId]); // eslint-disable-line react-hooks/exhaustive-deps
  const ownProfileId = useMemo(() => getProfileId(), [userId]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data: options, isLoading } = useGetDashboardProfilesQuery(undefined, { skip: !limited });

  return useMemo(() => {
    if (!limited) return { limited, loading: false, allows: () => true };
    const ids = new Set<number>((options ?? []).map((option) => option.profileId));
    if (ownProfileId) ids.add(ownProfileId);
    return { limited, loading: isLoading, allows: (profileId: number) => ids.has(profileId) };
  }, [limited, options, isLoading, ownProfileId]);
}
