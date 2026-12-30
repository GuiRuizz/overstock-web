import { MonitorIcon, MoonIcon, SunIcon } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { chooseTheme, useIsDark, useTheme, type Theme } from './theme'

const options = [
  { value: 'system', label: 'Automático', icon: MonitorIcon },
  { value: 'light', label: 'Claro', icon: SunIcon },
  { value: 'dark', label: 'Escuro', icon: MoonIcon },
] as const

export function ThemeMenu() {
  const theme = useTheme()
  const Icon = useIsDark() ? MoonIcon : SunIcon
  return (
    // Not modal, because hiding the scroll bar would move the page.
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <Button variant="outline" aria-label="Aparência" className="px-3">
          <Icon aria-hidden />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="bg-background z-50 min-w-48 rounded-xl border p-1.5 shadow-xl"
        >
          <DropdownMenu.Label className="text-muted-foreground px-3 py-1.5 text-sm">
            Aparência
          </DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={theme} onValueChange={(value) => chooseTheme(value as Theme)}>
            {options.map(({ value, label, icon: OptionIcon }) => (
              <DropdownMenu.RadioItem
                key={value}
                value={value}
                className="data-highlighted:bg-muted data-[state=checked]:bg-primary-soft data-[state=checked]:text-cobalt flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-3 font-medium -outline-offset-2! data-[state=checked]:font-semibold"
              >
                <OptionIcon aria-hidden className="size-4.5 shrink-0" />
                {label}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
