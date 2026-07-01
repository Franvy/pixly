import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'focus-ring inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md transition-[background-color,border-color,color,box-shadow,opacity] duration-150 ease-geist disabled:pointer-events-none',
  {
    variants: {
      variant: {
        // Primary: solid gray-1000 fill with background-100 label
        default:
          'bg-gray-1000 text-background-100 hover:opacity-90 active:opacity-80 disabled:bg-gray-100 disabled:text-gray-700',
        // Secondary: surface fill + translucent border
        secondary:
          'border border-gray-alpha-400 bg-background-100 text-gray-1000 hover:bg-gray-alpha-100 hover:border-gray-alpha-500 active:bg-gray-alpha-200 disabled:bg-gray-100 disabled:text-gray-700 disabled:border-gray-alpha-300',
        outline:
          'border border-gray-alpha-400 bg-background-100 text-gray-1000 hover:bg-gray-alpha-100 hover:border-gray-alpha-500 active:bg-gray-alpha-200 disabled:bg-gray-100 disabled:text-gray-700',
        // Tertiary: transparent, low-emphasis, tints on hover
        ghost:
          'border border-transparent bg-transparent text-gray-900 hover:bg-gray-alpha-100 hover:text-gray-1000 active:bg-gray-alpha-200 disabled:text-gray-700',
        // Selected / toggled-on state
        active:
          'bg-gray-1000 text-background-100 hover:opacity-90 active:opacity-80',
        // Destructive
        destructive:
          'bg-red-800 text-white hover:opacity-90 active:opacity-80 disabled:bg-gray-100 disabled:text-gray-700',
      },
      size: {
        default: 'h-10 px-2.5 t-button-14',
        sm: 'h-8 px-2.5 t-button-12',
        lg: 'h-12 px-3.5 t-button-16',
        icon: 'h-10 w-10 p-0',
        pill: 'h-8 gap-1.5 rounded-full px-3 t-button-12',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
  },
)
Button.displayName = 'Button'
export { Button, buttonVariants }
