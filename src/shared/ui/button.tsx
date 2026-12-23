import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/shared/lib/cn";

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-pane font-semibold whitespace-nowrap transition-colors duration-150 select-none data-disabled:cursor-not-allowed data-disabled:opacity-50 [&_svg]:size-5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-mangga text-gabi not-data-disabled:hover:bg-mangga-hover",
        secondary:
          "border border-line bg-gabi-raised text-kapis not-data-disabled:hover:border-kapis",
        ghost: "text-kapis not-data-disabled:hover:bg-gabi-raised",
        danger:
          "bg-gumamela text-gabi not-data-disabled:hover:bg-gumamela-hover",
      },
      size: {
        // 48 px is the smallest touch target in the design system.
        default: "min-h-12 px-5 text-base",
        large: "min-h-14 px-7 text-lg",
        icon: "size-12",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

export type ButtonProps = Omit<ButtonPrimitive.Props, "className"> &
  VariantProps<typeof buttonVariants> & { className?: string };

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <ButtonPrimitive
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
