import type { HTMLAttributes } from 'react';

import { cn } from '@/lib/cn';

type Variant = 'normal' | 'eleve' | 'priorite' | 'pro' | 'indigo';

const VARIANTS: Record<Variant, string> = {
  normal: 'bg-sante-50 text-sante-700',
  eleve: 'bg-ocre-50 text-ocre-600',
  priorite: 'bg-ocre-400 text-stone-900',
  pro: 'bg-terre-500 text-white',
  indigo: 'bg-indigo-50 text-indigo-700',
};

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: Variant;
}

/** Badge « card-pagne » (statuts, niveaux, PRO…).
 *  Marge droite élargie : sur un badge d'environ 16 px de haut, le coin coupé de
 *  18 px du motif traverse tout le bord droit et rognait la dernière lettre
 *  (« PRO » lu « PRC »). Le motif lui-même reste intact (patterns.css). */
export function Badge({ variant = 'normal', className, children, ...props }: BadgeProps) {
  return (
    <span
      // `h-fit` : enfant direct d'une rangée flex (alignement « stretch » par défaut), le badge
      // s'étirait sur toute la hauteur de la ligne (bloc plein sur l'écran des ordonnances).
      className={cn('inline-block h-fit card-pagne font-display font-extrabold text-[0.59375rem] pl-2 pr-[18px] py-0.5 leading-tight', VARIANTS[variant], className)}
      {...props}
    >
      {children}
    </span>
  );
}
