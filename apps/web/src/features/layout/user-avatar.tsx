import type { MeResponse } from '@molas/shared'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { initials } from '@/lib/name'
import { cn } from '@/lib/utils'

/** Avatar com as iniciais do usuário (verde claro, como no postomolas). */
export function UserAvatar({ me, className }: { me: MeResponse; className?: string }) {
  return (
    <Avatar className={cn('size-8', className)}>
      <AvatarFallback className="bg-brand-100 text-brand-500 text-[11px] font-semibold">{initials(me.user.name)}</AvatarFallback>
    </Avatar>
  )
}
