import { CheckIcon, ChevronDownIcon, ClockIcon, DatabaseIcon, PlusIcon } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useRef } from 'react'
import { providerName, providers, type Provider } from './providers'

/** Lexos Hub is here so people know that it is coming, but it cannot be connected yet. */
export type Choice = Provider | 'lexos_hub'

const itemClass =
  'data-highlighted:bg-muted data-[state=checked]:bg-primary-soft flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 -outline-offset-2!'

type Props = { value?: Choice; onChoose: (choice: Choice) => void; onOther: () => void }

export function ProviderMenu({ value, onChoose, onOther }: Props) {
  // The dialog takes the focus itself, so the menu must not take it back to its button.
  const opensDialog = useRef(false)
  return (
    // Not modal, because hiding the scroll bar would move the page.
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger className="border-input bg-background hover:border-primary data-[state=open]:border-primary group flex min-h-12 w-full items-center gap-3 rounded-lg border px-3 py-2 text-left">
        <DatabaseIcon aria-hidden className="text-primary size-5 shrink-0" />
        <span className={value ? 'flex-1 font-semibold' : 'text-muted-foreground flex-1'}>
          {value ? providerName(value) : 'Escolha o seu ERP'}
        </span>
        <ChevronDownIcon
          aria-hidden
          className="text-muted-foreground size-5 shrink-0 transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
        />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onCloseAutoFocus={(event) => {
            if (opensDialog.current) event.preventDefault()
            opensDialog.current = false
          }}
          className="bg-background z-50 max-h-(--radix-dropdown-menu-content-available-height) w-(--radix-dropdown-menu-trigger-width) min-w-64 overflow-y-auto rounded-xl border p-1.5 shadow-xl"
        >
          <DropdownMenu.RadioGroup value={value} onValueChange={(choice) => onChoose(choice as Choice)}>
            {Object.entries(providers).map(([id, { name, description }]) => (
              <DropdownMenu.RadioItem key={id} value={id} className={itemClass}>
                <span className="flex-1">
                  <span className="block font-semibold">{name}</span>
                  <span className="text-muted-foreground block text-sm">{description}</span>
                </span>
                <DropdownMenu.ItemIndicator>
                  <CheckIcon aria-hidden className="text-primary size-5" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
            <DropdownMenu.RadioItem value="lexos_hub" className={itemClass}>
              <span className="flex-1">
                <span className="block font-semibold">Lexos Hub</span>
                <span className="text-muted-foreground block text-sm">Em preparação</span>
              </span>
              <ClockIcon aria-hidden className="text-muted-foreground size-5" />
            </DropdownMenu.RadioItem>
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator className="bg-border my-1.5 h-px" />
          <DropdownMenu.Item
            className={`${itemClass} text-primary font-semibold`}
            onSelect={() => {
              opensDialog.current = true
              onOther()
            }}
          >
            <PlusIcon aria-hidden className="size-5 shrink-0" />
            Adicionar outro ERP
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
