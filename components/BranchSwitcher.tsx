"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { useBranch } from "@/contexts/BranchContext";
import { useShift } from "@/contexts/ShiftContext";
import type { Branch } from "@/types/domain";

// Pages that only exist for regular branches / need team-leader rights.
const COMMISSARY_BLOCKED = new Set(["store", "sales", "cash-on-hand", "discounts"]);
const MANAGER_ONLY = new Set(["management", "discounts"]);

// Branch card in the sidebar. For workers assigned to more than one branch it
// becomes a dropdown that moves them to the same page in another branch.
export default function BranchSwitcher() {
	const { user, isUserOwner, hasManagerPrivileges } = useAuth();
	const { currentBranch, availableBranches } = useBranch();
	const { activeShift } = useShift();
	const router = useRouter();
	const pathname = usePathname();

	const [open, setOpen] = useState(false);
	const [pending, setPending] = useState<Branch | null>(null);
	const containerRef = useRef<HTMLDivElement>(null);

	const canSwitch = !isUserOwner() && availableBranches.length > 1;

	const closeMenu = () => {
		setOpen(false);
		setPending(null);
	};

	// Close on outside click / Escape
	useEffect(() => {
		if (!open) return;
		const onPointer = (e: PointerEvent) => {
			if (!containerRef.current?.contains(e.target as Node)) closeMenu();
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") closeMenu();
		};
		document.addEventListener("pointerdown", onPointer);
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("pointerdown", onPointer);
			document.removeEventListener("keydown", onKey);
		};
	}, [open]);

	if (!currentBranch) return null;

	// The shift this user opened here — switching leaves it running.
	const ownOpenShift =
		activeShift && activeShift.cashier_id === user?.id ? activeShift : null;

	// Same page in the target branch, falling back when it doesn't apply there.
	const targetPath = (target: Branch) => {
		const segments = pathname.split("/").filter(Boolean);
		const page = segments[1] ?? "store";
		const isCommissary = target.type === "commissary";
		const home = isCommissary ? "inventory" : "store";

		let next = page;
		if (isCommissary && COMMISSARY_BLOCKED.has(page)) next = home;
		if (!isCommissary && page === "dashboard") next = home;
		if (MANAGER_ONLY.has(page) && !hasManagerPrivileges(target.id)) next = home;
		// Keep deeper paths (e.g. /sales/123) only when the page itself is kept
		const rest = next === page ? segments.slice(2) : [];
		return `/${[target.id, next, ...rest].join("/")}`;
	};

	const goTo = (target: Branch) => {
		closeMenu();
		router.push(targetPath(target));
	};

	const handleSelect = (target: Branch) => {
		if (target.id === currentBranch.id) return closeMenu();
		if (ownOpenShift) return setPending(target);
		goTo(target);
	};

	const typeBadge = (branch: Branch) =>
		branch.type && branch.type !== "branch" ? (
			<span className='px-2 py-0.5 rounded-full text-2.5 font-semibold bg-accent/15 text-accent capitalize'>
				{branch.type}
			</span>
		) : null;

	const branchSummary = (
		<div className='min-w-0 text-left'>
			<div className='flex items-center gap-1.5 flex-wrap'>
				<h3 className='text-3 font-bold text-secondary truncate'>
					{currentBranch.name}
				</h3>
				{typeBadge(currentBranch)}
			</div>
			<p className='text-3 text-secondary/70 mt-1 leading-tight truncate'>
				{currentBranch.address}
			</p>
		</div>
	);

	if (!canSwitch) {
		return (
			<div className='px-4 py-3 border-b border-gray-200 bg-primary'>
				{branchSummary}
			</div>
		);
	}

	return (
		<div ref={containerRef} className='relative border-b border-gray-200 bg-primary'>
			<button
				type='button'
				onClick={() => (open ? closeMenu() : setOpen(true))}
				aria-haspopup='listbox'
				aria-expanded={open}
				className='group w-full flex items-center gap-2 px-4 py-3 hover:bg-accent/5 transition-colors'>
				<div className='flex-1 min-w-0'>{branchSummary}</div>
				<span className='shrink-0 flex flex-col items-center gap-0.5 text-secondary/50 group-hover:text-accent transition-colors'>
					<svg className='size-4' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
						<path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M8 9l4-4 4 4m0 6l-4 4-4-4' />
					</svg>
					<span className='text-2.5 font-semibold'>Switch</span>
				</span>
			</button>

			{open && (
				<div className='absolute left-2 right-2 top-full mt-1 z-50 rounded-xl border border-gray-200 bg-primary shadow-xl overflow-hidden'>
					{pending ? (
						<div className='p-3 space-y-3'>
							<div className='rounded-lg bg-accent/10 px-3 py-2'>
								<p className='text-3 font-semibold text-secondary'>
									Your shift at {currentBranch.name} is still open
								</p>
								<p className='text-3 text-secondary/70 mt-1 leading-snug'>
									It keeps running while you&apos;re at {pending.name}. Close it first if
									you&apos;re done here.
								</p>
							</div>
							<div className='flex gap-2'>
								<button
									type='button'
									onClick={() => setPending(null)}
									className='flex-1 rounded-lg border border-gray-200 px-3 py-2 text-3 font-semibold text-secondary hover:bg-gray-50'>
									Back
								</button>
								<button
									type='button'
									onClick={() => goTo(pending)}
									className='flex-1 rounded-lg bg-accent px-3 py-2 text-3 font-semibold text-primary hover:bg-accent/80'>
									Switch anyway
								</button>
							</div>
						</div>
					) : (
						<>
							<p className='px-3 pt-3 pb-1 text-2.5 font-bold text-secondary/60 uppercase tracking-wider'>
								Your branches
							</p>
							<ul role='listbox' className='max-h-72 overflow-y-auto pb-1'>
								{availableBranches.map((branch) => {
									const isCurrent = branch.id === currentBranch.id;
									return (
										<li key={branch.id}>
											<button
												type='button'
												role='option'
												aria-selected={isCurrent}
												onClick={() => handleSelect(branch)}
												className={`w-full flex items-center gap-2 px-3 py-2.5 text-left transition-colors ${
													isCurrent ? "bg-accent/10" : "hover:bg-accent/5"
												}`}>
												<div className='flex-1 min-w-0'>
													<div className='flex items-center gap-1.5'>
														<span className={`text-3 font-semibold truncate ${isCurrent ? "text-accent" : "text-secondary"}`}>
															{branch.name}
														</span>
														{typeBadge(branch)}
													</div>
													{branch.address && (
														<p className='text-2.5 text-secondary/60 truncate'>{branch.address}</p>
													)}
												</div>
												{isCurrent && (
													<svg className='size-4 shrink-0 text-accent' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
														<path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2.5} d='M5 13l4 4L19 7' />
													</svg>
												)}
											</button>
										</li>
									);
								})}
							</ul>
						</>
					)}
				</div>
			)}
		</div>
	);
}
