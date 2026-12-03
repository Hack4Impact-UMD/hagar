import { useQuery } from "@tanstack/react-query";
import { ProfileAvatar } from "@frontend/components/profile/ProfileAvatar.tsx";
import { trpc } from "@frontend/lib/trpc.ts";

/** "Made by:" the author, with their photo in front of their name. */
export function ViewAuthor({ uid }: { uid: string }) {
  const info = useQuery(trpc.users.info.queryOptions({ uids: [uid] }));
  const user = info.data?.[0];
  // A failed lookup or an account that no longer exists is said so, rather
  // than leaving the sentence unfinished. Nothing shows while it loads.
  // The names get vertical padding, cancelled by a negative margin, so `truncate`
  // doesn't clip letters that hang below the line.
  const missing = info.isError || (info.isSuccess && !user);

  return (
    <p className="flex min-w-0 flex-1 items-center gap-2 text-lg leading-none font-medium text-muted-foreground">
      <span className="shrink-0">Made by:</span>
      {user && (
        <>
          <ProfileAvatar
            photoPath={user.photoPath}
            firstName={user.firstName}
            lastName={user.lastName}
            className="size-6 shrink-0"
          />
          <span className="-my-1 truncate py-1">
            {user.firstName} {user.lastName}
          </span>
        </>
      )}
      {missing && <span className="-my-1 truncate py-1">an unknown user</span>}
    </p>
  );
}
