import * as React from 'react'
import { cn } from '@/lib/utils'

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        'focus-ring t-label-14 flex h-10 w-full rounded-md border border-gray-alpha-400 bg-background-100 px-3 text-gray-1000 transition-[border-color,box-shadow] duration-150 ease-geist placeholder:text-gray-700 hover:border-gray-alpha-500 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-700',
        className,
      )}
      ref={ref}
      {...props}
    />
  ),
)
Input.displayName = 'Input'
export { Input }
