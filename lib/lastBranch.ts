// Remembers the branch a multi-branch worker was last in, per user, so login
// returns them there instead of always landing on their first assignment.

const keyFor = (userId: string) => `lastBranchId:${userId}`;

export function getLastBranchId(userId: string): string | null {
	try {
		return localStorage.getItem(keyFor(userId));
	} catch {
		return null;
	}
}

export function setLastBranchId(userId: string, branchId: string) {
	try {
		localStorage.setItem(keyFor(userId), branchId);
	} catch {
		// Storage unavailable (private mode etc.) — just fall back to the first branch.
	}
}

// The branch to land on after login: the last-used one if still assigned,
// otherwise the first active assignment.
export function pickStartBranchId(
	userId: string,
	roleAssignments: { branchId: string; isActive?: boolean }[]
): string | null {
	const active = roleAssignments.filter((ra) => ra.isActive !== false);
	const last = getLastBranchId(userId);
	if (last && active.some((ra) => ra.branchId === last)) return last;
	return active[0]?.branchId ?? roleAssignments[0]?.branchId ?? null;
}
