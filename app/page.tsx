"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import PageLoader from "@/components/PageLoader";
import { pickStartBranchId } from "@/lib/lastBranch";
export default function RootPage() {
	const router = useRouter();
	const { user, loading, isAuthenticated, isUserOwner } = useAuth();

	useEffect(() => {
		if (!loading) {
			if (isAuthenticated && user) {
				// Check if user is owner
				if (isUserOwner()) {
					router.push("/owner/dashboard");
					return;
				}

				// Check if user has branch assignments
				const branchId = pickStartBranchId(user.id, user.roleAssignments ?? []);
				if (branchId) {
					router.push(`/${branchId}/store`);
				} else {
					// User has no branch assignments - redirect to login
					console.log("User has no branch assignments. Redirecting to login.");
					router.push("/login");
				}
			} else {
				// User is not authenticated, redirect to login
				router.push("/login");
			}
		}
	}, [loading, isAuthenticated, user, isUserOwner, router]);

	return (
		<div className='flex items-center justify-center h-screen gap-3 bg-background'>
			<PageLoader text="Loading…" />
		</div>
	);
}
