import type { ComponentProps } from 'react'
import { type FieldValues, FormProvider, type SubmitHandler, type UseFormReturn } from 'react-hook-form'
import { cn } from '@/lib/utils'

interface FormProps<TInput extends FieldValues, TOutput extends FieldValues>
  extends Omit<ComponentProps<'form'>, 'onSubmit'> {
  form: UseFormReturn<TInput, unknown, TOutput>
  /** Recebe os valores já validados/transformados pelo resolver (ex.: zod output). */
  onSubmit: SubmitHandler<TOutput>
}

/** Envolve um formulário react-hook-form: provider + submit + validação nativa desligada. */
export function Form<TInput extends FieldValues, TOutput extends FieldValues = TInput>({
  form,
  onSubmit,
  className,
  children,
  ...props
}: FormProps<TInput, TOutput>) {
  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={form.handleSubmit(onSubmit)} className={cn('grid gap-5', className)} {...props}>
        {children}
      </form>
    </FormProvider>
  )
}
