import React, { useState, useEffect } from "react";
import Image from "next/image";
import { workerService, Worker } from "@/services/workerService";
import { Branch } from "@/services/branchService";
import DropdownField from "@/components/DropdownField";
import LoadingSpinner from "@/components/LoadingSpinner";

type Role = "team_leader" | "cashier";

interface AssignmentRow {
	branchId: string;
	role: Role;
}

interface AssignBranchModalProps {
	isOpen: boolean;
	worker: Worker | null;
	branches: Branch[];
	userAccessibleBranches: string[];
	isOwner: boolean;
	onClose: () => void;
	onSuccess: () => void;
}

export default function AssignBranchModal({
	isOpen,
	worker,
	branches,
	userAccessibleBranches,
	isOwner,
	onClose,
	onSuccess,
}: AssignBranchModalProps) {
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	// One entry per branch the worker should be active at
	const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
	const [newBranchId, setNewBranchId] = useState<string>("");
	const [newRole, setNewRole] = useState<Role>("cashier");
	// Bumped after each add so the uncontrolled dropdowns reset
	const [addRowKey, setAddRowKey] = useState(0);

	// Get available branches based on user permissions
	const availableBranches = isOwner
		? branches
		: branches.filter((branch) => userAccessibleBranches.includes(branch.id));
	const canManageBranch = (branchId: string) =>
		isOwner || userAccessibleBranches.includes(branchId);
	const branchName = (branchId: string) =>
		branches.find((b) => b.id === branchId)?.name ?? "Unknown branch";

	// Real (non-event) active assignments as they are saved right now
	const savedAssignments = (worker?.roleAssignments ?? [])
		.filter((a) => a.isActive && !a.viaEvent)
		.map((a) => ({ branchId: a.branchId, role: a.role }));

	const addableBranches = availableBranches.filter(
		(branch) => !assignments.some((a) => a.branchId === branch.id)
	);

	// Initialize assignments when worker changes
	useEffect(() => {
		if (worker && isOpen) {
			setAssignments(
				worker.roleAssignments
					.filter((a) => a.isActive && !a.viaEvent)
					.map((a) => ({ branchId: a.branchId, role: a.role }))
			);
			setNewBranchId("");
			setNewRole("cashier");
			setAddRowKey((k) => k + 1);
			setError(null);
		}
	}, [worker, isOpen]);

	const handleAddAssignment = () => {
		if (!newBranchId) return;
		setAssignments((prev) => [...prev, { branchId: newBranchId, role: newRole }]);
		setNewBranchId("");
		setNewRole("cashier");
		setAddRowKey((k) => k + 1);
	};

	const handleRemoveAssignment = (branchId: string) => {
		setAssignments((prev) => prev.filter((a) => a.branchId !== branchId));
	};

	const handleRoleChange = (branchId: string, role: Role) => {
		setAssignments((prev) =>
			prev.map((a) => (a.branchId === branchId ? { ...a, role } : a))
		);
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();

		if (!worker) return;

		if (assignments.length === 0 && !worker.isOwner) {
			setError("Worker must be assigned to at least one branch");
			return;
		}

		setLoading(true);
		setError(null);

		try {
			const removed = savedAssignments.filter(
				(s) => !assignments.some((a) => a.branchId === s.branchId)
			);
			const added = assignments.filter(
				(a) => !savedAssignments.some((s) => s.branchId === a.branchId)
			);
			const roleChanged = assignments.filter((a) =>
				savedAssignments.some((s) => s.branchId === a.branchId && s.role !== a.role)
			);

			for (const r of removed) {
				await workerService.removeWorkerFromBranch(worker.id, r.branchId);
			}
			for (const a of added) {
				// Also reactivates a previously removed assignment at that branch
				await workerService.assignWorkerToBranch(worker.id, a.branchId, a.role);
			}
			for (const c of roleChanged) {
				await workerService.updateWorkerRole(worker.id, c.branchId, c.role);
			}

			onSuccess();
			handleClose();
		} catch (err: unknown) {
			console.error("Error updating branch assignments:", err);
			setError(err instanceof Error ? err.message : "Failed to update branch assignments");
		} finally {
			setLoading(false);
		}
	};

	const handleClose = () => {
		if (!loading) {
			setError(null);
			onClose();
		}
	};

	if (!isOpen || !worker) return null;

	// Prevent assigning branches to admins
	if (worker.isOwner) {
		return (
			<div className='fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 z-50'>
				<div className='bg-white rounded-2xl p-8 max-w-lg w-full mx-4'>
					<div className='text-center py-8'>
						<div className='w-14 h-14 mx-auto mb-4 rounded-full border border-accent/30 flex items-center justify-center text-accent'>
							<svg
								className='w-8 h-8 text-accent'
								fill='none'
								stroke='currentColor'
								viewBox='0 0 24 24'>
								<path
									strokeLinecap='round'
									strokeLinejoin='round'
									strokeWidth={2}
									d='M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L3.314 16.5c-.77.833.192 2.5 1.732 2.5z'
								/>
							</svg>
						</div>
						<h3 className='text-lg font-bold text-secondary mb-2'>
							Cannot Assign Admin
						</h3>
						<p className='text-secondary/60 mb-6'>
							Admins have global access and cannot be assigned to specific
							branches. They automatically have access to all branches through
							their admin privileges.
						</p>
						<button
							onClick={onClose}
							className='bg-accent text-primary px-6 py-2 rounded-lg hover:bg-accent/90 font-semibold'>
							Understood
						</button>
					</div>
				</div>
			</div>
		);
	}

	return (
		<div className='fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 z-50'>
			<div className='bg-white rounded-2xl p-8 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto'>
				{loading ? (
					<div className='text-center py-12'>
						<div className='w-12 h-12 rounded-xl mx-auto mb-4 flex items-center justify-center'>
							<LoadingSpinner size="lg" />
						</div>
						<h3 className='text-lg font-bold text-secondary mb-2'>
							Updating Assignments...
						</h3>
						<p className='text-secondary opacity-70'>
							Saving branch assignments and roles
						</p>
					</div>
				) : (
					<>
						{/* Header */}
						<div className='flex items-center justify-between mb-6'>
							<div className='flex items-center'>
									<svg
										className='w-6 h-6 text-accent'
										fill='none'
										stroke='currentColor'
										viewBox='0 0 24 24'>
										<path
											strokeLinecap='round'
											strokeLinejoin='round'
											strokeWidth={2}
											d='M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4'
										/>
									</svg>
								<div>
									<h3 className='text-lg font-bold text-secondary'>
										Manage Branch Assignments
									</h3>
									<p className='text-xs text-secondary/70'>
										Assign worker to branches and set their roles
									</p>
								</div>
							</div>
							<button aria-label="Close"
								onClick={handleClose}
								className='text-secondary/40 hover:text-secondary/60 p-2'>
								<svg
									className='w-6 h-6'
									fill='none'
									stroke='currentColor'
									viewBox='0 0 24 24'>
									<path
										strokeLinecap='round'
										strokeLinejoin='round'
										strokeWidth={2}
										d='M6 18L18 6M6 6l12 12'
									/>
								</svg>
							</button>
						</div>

						{/* Worker Info */}
						<div className='bg-secondary/5 rounded-lg p-4 mb-6'>
							<div className='flex items-center'>
								{worker.profilePicture ? (
									<Image
										src={worker.profilePicture}
										alt={`${worker.name} profile`}
										className='w-12 h-12 rounded-full mr-4'
									/>
								) : (
									<div className='w-12 h-12 bg-secondary/10 rounded-full flex items-center justify-center mr-4'>
										<span className='text-base font-medium text-secondary/70'>
											{worker.name.charAt(0).toUpperCase()}
										</span>
									</div>
								)}
								<div>
									<div className='font-medium text-secondary'>{worker.name}</div>
									<div className='text-xs text-secondary/50'>{worker.email}</div>
									{worker.isOwner && (
										<div className='inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-accent/10 text-accent/80 mt-1'>
											Admin
										</div>
									)}
								</div>
							</div>
						</div>

						{/* Error Display */}
						{error && (
							<div className='mb-6 p-4 bg-error/5 border border-error/20 rounded-lg'>
								<div className='flex items-center'>
									<svg
										className='w-5 h-5 text-error/40 mr-2'
										fill='currentColor'
										viewBox='0 0 20 20'>
										<path
											fillRule='evenodd'
											d='M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z'
											clipRule='evenodd'
										/>
									</svg>
									<span className='text-error text-xs'>{error}</span>
								</div>
							</div>
						)}

						{/* Branch Assignment */}
						<form onSubmit={handleSubmit} className='space-y-6'>
							{/* Current assignments */}
							<div>
								<label className='block text-xs font-medium text-secondary/70 mb-2'>
									Assigned Branches
									<span className='text-error/50 ml-1'>*</span>
								</label>
								{assignments.length === 0 ? (
									<div className='text-center py-4 text-xs text-secondary/50 border border-dashed border-secondary/20 rounded-lg'>
										Not assigned to any branch yet
									</div>
								) : (
									<div className='space-y-2'>
										{assignments.map((assignment) => {
											const editable = canManageBranch(assignment.branchId);
											return (
												<div
													key={`${assignment.branchId}-${addRowKey}`}
													className='flex items-center gap-3 border border-secondary/15 rounded-lg p-2 pl-4'>
													<div className='flex-1 min-w-0 text-sm font-medium text-secondary truncate'>
														{branchName(assignment.branchId)}
													</div>
													{editable ? (
														<div className='w-40 shrink-0'>
															<DropdownField
																options={["Cashier", "Team Leader"]}
																defaultValue={
																	assignment.role === "cashier" ? "Cashier" : "Team Leader"
																}
																onChange={(value) =>
																	handleRoleChange(
																		assignment.branchId,
																		value === "Team Leader" ? "team_leader" : "cashier"
																	)
																}
																roundness='lg'
																height={38}
																valueAlignment='left'
																shadow={false}
																fontSize='14px'
																padding='12px'
															/>
														</div>
													) : (
														<span className='text-xs text-secondary/50 shrink-0'>
															{assignment.role === "cashier" ? "Cashier" : "Team Leader"}
														</span>
													)}
													<button
														type='button'
														aria-label={`Remove from ${branchName(assignment.branchId)}`}
														onClick={() => handleRemoveAssignment(assignment.branchId)}
														disabled={!editable}
														className='p-2 text-secondary/40 hover:text-error rounded-lg transition-colors disabled:opacity-30 disabled:hover:text-secondary/40'>
														<svg
															className='w-5 h-5'
															fill='none'
															stroke='currentColor'
															viewBox='0 0 24 24'>
															<path
																strokeLinecap='round'
																strokeLinejoin='round'
																strokeWidth={2}
																d='M6 18L18 6M6 6l12 12'
															/>
														</svg>
													</button>
												</div>
											);
										})}
									</div>
								)}
							</div>

							{/* Add another branch */}
							<div>
								<label className='block text-xs font-medium text-secondary/70 mb-2'>
									Add Branch
								</label>
								{addableBranches.length === 0 ? (
									<div className='text-center py-4 text-xs text-secondary/50 border border-secondary/20 rounded-lg'>
										{availableBranches.length === 0
											? "No branches available"
											: "Already assigned to every branch you manage"}
									</div>
								) : (
									<div key={addRowKey} className='flex flex-col sm:flex-row gap-3'>
										<div className='flex-1'>
											<DropdownField
												options={[
													"Select a branch",
													...addableBranches.map((branch) => branch.name),
												]}
												defaultValue='Select a branch'
												onChange={(value) => {
													const branch = addableBranches.find((b) => b.name === value);
													setNewBranchId(branch?.id ?? "");
												}}
												roundness='lg'
												height={42}
												valueAlignment='left'
												shadow={false}
												fontSize='14px'
												padding='12px'
												maxVisibleOptions={5}
											/>
										</div>
										<div className='sm:w-40'>
											<DropdownField
												options={["Cashier", "Team Leader"]}
												defaultValue='Cashier'
												onChange={(value) =>
													setNewRole(value === "Team Leader" ? "team_leader" : "cashier")
												}
												roundness='lg'
												height={42}
												valueAlignment='left'
												shadow={false}
												fontSize='14px'
												padding='12px'
											/>
										</div>
										<button
											type='button'
											onClick={handleAddAssignment}
											disabled={!newBranchId}
											className='h-10.5 px-4 border border-accent text-accent rounded-lg text-sm font-medium hover:bg-accent/10 transition-colors disabled:opacity-40 disabled:hover:bg-transparent'>
											Add
										</button>
									</div>
								)}
							</div>

							{/* Form Actions */}
							<div className='flex flex-col sm:flex-row gap-3 pt-6 border-t border-gray-200'>
								<button
									type='button'
									onClick={handleClose}
									className='flex-1 py-3 px-4 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50 transition-colors'>
									Cancel
								</button>
								<button
									type='submit'
									disabled={loading}
									className='flex-1 py-3 px-4 bg-accent text-primary rounded-lg font-medium hover:bg-accent/90 transition-colors disabled:opacity-50'>
									Save Assignments
								</button>
							</div>
						</form>
					</>
				)}
			</div>
		</div>
	);
}
