'use client'
import * as React from 'react'
import * as SliderPrimitive from '@radix-ui/react-slider'
import { cn } from '@/lib/utils'

const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SliderPrimitive.Root
    ref={ref}
    className={cn('relative flex w-full touch-none select-none items-center', className)}
    {...props}
  >
    <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-gray-alpha-300">
      <SliderPrimitive.Range className="absolute h-full rounded-full bg-gray-1000" />
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb className="focus-ring block h-4 w-4 rounded-full border border-gray-alpha-500 bg-background-100 shadow-geist-card transition-colors duration-150 ease-geist hover:border-gray-alpha-600 disabled:pointer-events-none disabled:opacity-50" />
  </SliderPrimitive.Root>
))
Slider.displayName = SliderPrimitive.Root.displayName
export { Slider }
