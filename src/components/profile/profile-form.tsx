"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { updateProfile } from "@/actions/events";
import { toastResult } from "@/lib/action-toast";
import { WEEKDAY_NAMES } from "@/lib/rest-day";

type ProfileFormProps = {
  name: string;
  personnelNo: string;
  designation: string;
  department: string;
  /** Weekly rest day as `Date.getDay()`. */
  restWeekday: number;
};

export function ProfileForm({
  name,
  personnelNo,
  designation,
  department,
  restWeekday,
}: ProfileFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-4"
      action={(formData) => {
        startTransition(async () => {
          if (toastResult(await updateProfile(formData), "Profile saved")) {
            router.refresh();
          }
        });
      }}
    >
      <div>
        <Label htmlFor="profile-name">Name</Label>
        <Input id="profile-name" name="name" defaultValue={name} required />
      </div>
      <div>
        <Label htmlFor="profile-employment-no">Employment No.</Label>
        <Input
          id="profile-employment-no"
          name="personnelNo"
          defaultValue={personnelNo}
        />
      </div>
      <div>
        <Label htmlFor="profile-designation">Designation</Label>
        <Input
          id="profile-designation"
          name="designation"
          defaultValue={designation}
        />
      </div>
      <div>
        <Label htmlFor="profile-department">Department</Label>
        <Input
          id="profile-department"
          name="department"
          defaultValue={department}
        />
      </div>
      <div>
        <Label htmlFor="profile-rest-day">Weekly rest day</Label>
        <Select
          id="profile-rest-day"
          name="restWeekday"
          defaultValue={String(restWeekday)}
        >
          {WEEKDAY_NAMES.map((dayName, i) => (
            <option key={dayName} value={i}>
              {dayName}
            </option>
          ))}
        </Select>
        <p className="mt-1 text-xs text-muted-foreground">
          Work on this day earns CR automatically, and CL and CR leave skip it.
          Saved entries keep their day counts until you edit them.
        </p>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
