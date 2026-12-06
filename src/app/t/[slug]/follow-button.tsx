import Link from "next/link";
import { Star } from "lucide-react";
import { getUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { toggleFollow } from "@/app/actions/tournaments";
import { ConfirmButton } from "@/components/confirm-button";
import { Button } from "@/components/ui/button";

export async function FollowButton({ tournamentId }: { tournamentId: string }) {
  const user = await getUser();
  if (!user) {
    return (
      <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/login" />}>
        <Star className="size-3.5" /> Follow
      </Button>
    );
  }
  const following = await prisma.tournamentFollow.findUnique({
    where: { userId_tournamentId: { userId: user.id, tournamentId } },
  });
  return (
    <ConfirmButton variant={following ? "secondary" : "outline"} size="sm" action={toggleFollow.bind(null, tournamentId)}>
      <Star className={following ? "size-3.5 fill-current text-primary" : "size-3.5"} /> {following ? "Following" : "Follow"}
    </ConfirmButton>
  );
}
