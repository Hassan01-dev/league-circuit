"use client";

import { useCallback, useState } from "react";
import { registerTeam } from "@/app/actions/tournaments";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { TeamPicker, type PickerTeam } from "@/components/team-picker";

export function RegisterTeamForm({
  tournamentId,
  teams,
  placeholder,
  successMessage,
  submitLabel,
}: {
  tournamentId: string;
  teams: PickerTeam[];
  placeholder: string;
  successMessage: string;
  submitLabel: string;
}) {
  const [resetKey, setResetKey] = useState(0);
  const handleSuccess = useCallback(() => setResetKey((k) => k + 1), []);

  return (
    <ActionForm
      action={registerTeam.bind(null, tournamentId)}
      className="flex items-end gap-2 pt-2"
      successMessage={successMessage}
      onSuccess={handleSuccess}
    >
      <div className="grid flex-1 gap-1">
        <TeamPicker key={resetKey} teams={teams} placeholder={placeholder} />
      </div>
      <SubmitButton size="sm" variant="outline">
        {submitLabel}
      </SubmitButton>
    </ActionForm>
  );
}
