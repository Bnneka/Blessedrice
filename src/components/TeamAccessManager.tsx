import React, { useState } from 'react';
import { UserPlus, Trash2, Check, X } from 'lucide-react';
import {
  AccessRequest,
  SCHEMA_LIMITS,
  StaffMember,
  TeamInvite,
  UserRole,
  formatTimestamp,
} from '../types/domain';

interface TeamAccessManagerProps {
  currentUserUid: string;
  staff: StaffMember[];
  staffEmails: Record<string, string>;
  invites: TeamInvite[];
  accessRequests: AccessRequest[];
  onInviteMember: (email: string, displayName: string, role: UserRole) => Promise<void>;
  onRevokeInvite: (inviteId: string) => Promise<void>;
  onUpdateStaffRole: (member: StaffMember, newRole: UserRole) => Promise<void>;
  onToggleStaffActive: (member: StaffMember) => Promise<void>;
  onApproveRequest: (req: AccessRequest, role: UserRole) => Promise<void>;
  onDeclineRequest: (req: AccessRequest) => Promise<void>;
}

export const TeamAccessManager: React.FC<TeamAccessManagerProps> = ({
  currentUserUid,
  staff,
  staffEmails,
  invites,
  accessRequests,
  onInviteMember,
  onRevokeInvite,
  onUpdateStaffRole,
  onToggleStaffActive,
  onApproveRequest,
  onDeclineRequest,
}) => {
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('salesperson');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const pendingRequests = accessRequests.filter((r) => r.status === 'pending');

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = displayName.trim();

    if (
      trimmedEmail.length < SCHEMA_LIMITS.EMAIL_MIN ||
      trimmedEmail.length > SCHEMA_LIMITS.EMAIL_MAX ||
      !trimmedEmail.includes('@')
    ) {
      setError('Enter a valid Google email address.');
      return;
    }
    if (
      trimmedName.length < SCHEMA_LIMITS.DISPLAY_NAME_MIN ||
      trimmedName.length > SCHEMA_LIMITS.DISPLAY_NAME_MAX
    ) {
      setError('Enter a display name (1–80 characters).');
      return;
    }

    setSubmitting(true);
    try {
      await onInviteMember(trimmedEmail, trimmedName, role);
      setEmail('');
      setDisplayName('');
      setRole('salesperson');
      setSuccessMsg(`Invited ${trimmedEmail} as ${role === 'admin' ? 'Admin' : 'Salesperson'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send invite.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Team Access</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Manage the two workspace access levels: Administrators and Salespeople.
        </p>
      </div>

      {/* Invite Form */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Authorize a Team Member
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Add their Google email below. As soon as they sign in with Google, they will receive their assigned access.
        </p>

        <form onSubmit={handleInviteSubmit} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Samuel Okafor"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
            />
          </div>
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">Google Email</label>
            <input
              type="email"
              required
              maxLength={SCHEMA_LIMITS.EMAIL_MAX}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="salesperson@gmail.com"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Access Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
            >
              <option value="salesperson">Salesperson</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>{submitting ? 'Saving...' : 'Authorize'}</span>
            </button>
          </div>
        </form>

        {error && (
          <div className="mt-4 border border-red-200 bg-red-50 rounded-lg px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="mt-4 border border-emerald-200 bg-emerald-50 rounded-lg px-3 py-2 text-xs text-emerald-800">
            {successMsg}
          </div>
        )}
      </section>

      {/* Pending Access Requests */}
      {pendingRequests.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Pending Access Requests ({pendingRequests.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-200">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900">{req.displayName}</div>
                  <div className="text-xs text-slate-500">
                    {req.email} · Requested {formatTimestamp(req.createdAt)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onApproveRequest(req, 'salesperson')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Approve Salesperson</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onApproveRequest(req, 'admin')}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    Approve Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeclineRequest(req)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-slate-300 rounded-lg hover:bg-red-50 whitespace-nowrap"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Decline</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Active Staff Directory */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Active Team Members ({staff.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">Member</th>
                <th className="py-2.5 px-4">Email</th>
                <th className="py-2.5 px-4">Access Role</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {staff.map((member) => {
                const isSelf = member.uid === currentUserUid;
                return (
                  <tr key={member.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {member.displayName} {isSelf ? '(You)' : ''}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 text-xs">
                      {staffEmails[member.uid] || '—'}
                    </td>
                    <td className="py-2.5 px-4">
                      {isSelf ? (
                        <span className="text-xs font-medium text-slate-900 capitalize">
                          {member.role}
                        </span>
                      ) : (
                        <select
                          value={member.role}
                          onChange={(e) => onUpdateStaffRole(member, e.target.value as UserRole)}
                          className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-md"
                        >
                          <option value="salesperson">Salesperson</option>
                          <option value="admin">Admin</option>
                        </select>
                      )}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`text-xs font-medium ${
                          member.active ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {member.active ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => onToggleStaffActive(member)}
                          className="text-xs font-medium text-slate-600 hover:text-slate-900"
                        >
                          {member.active ? 'Suspend' : 'Reactivate'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pending Invites */}
      {invites.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Authorized Invitations ({invites.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-200">
            {invites.map((inv) => (
              <div key={inv.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    {inv.displayName} ·{' '}
                    <span className="font-normal text-slate-600">{inv.email}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 capitalize">
                    Role: {inv.role} · Added {formatTimestamp(inv.createdAt)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRevokeInvite(inv.id)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-700"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Revoke</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
