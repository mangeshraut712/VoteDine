"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, type ComponentProps } from "react";
import { invitationPath } from "@/lib/room-invite";

type Props = Omit<ComponentProps<typeof Link>, "href"> & { href: "/login" | "/register" };

function Destination({ href, ...props }: Props) {
  const query = useSearchParams();
  return <Link {...props} href={invitationPath(href, query.get("code"))} />;
}

export function InvitationLink(props: Props) {
  return (
    <Suspense fallback={<Link {...props} />}>
      <Destination {...props} />
    </Suspense>
  );
}
