import PresenceDot from "./PresenceDot"

export type ChatAvatarProps = {
  initials: string
  /** Omit to render no presence dot (other screens keep their old look). */
  online?: boolean
  size?: "sm" | "md" | "lg"
}

const SIZES = {
  sm: "h-8 w-8 text-[10px]",
  md: "h-10 w-10 text-xs",
  lg: "h-12 w-12 text-sm",
}

/** Initials in a soft circle, with an optional presence dot. */
export default function ChatAvatar({ initials, online, size = "md" }: ChatAvatarProps) {
  return (
    <span className="relative inline-flex shrink-0" aria-hidden={online === undefined ? undefined : false}>
      <span
        aria-hidden="true"
        className={`flex items-center justify-center rounded-full bg-primary-soft font-semibold text-primary ${SIZES[size]}`}
      >
        {initials}
      </span>
      {online !== undefined && <PresenceDot online={online} />}
    </span>
  )
}
