import { PasswordChangeForm } from "@/components/admin/password-change-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function AdminSecurityPage() {
  return (
    <div className="mx-auto grid w-full max-w-2xl gap-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">
          Account security
        </p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Change password</h1>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Update your administrator password</CardTitle>
          <CardDescription>
            Use at least 12 characters. Changing the password revokes all active
            sessions and signs you out.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PasswordChangeForm />
        </CardContent>
      </Card>
    </div>
  );
}
