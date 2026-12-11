import { useLayoutEffect } from 'react';
import NatureCargo from '../components/NatureCargo';

type NatureCargoPageProps = {
  embedded?: boolean;
};

export default function NatureCargoPage({ embedded = false }: NatureCargoPageProps) {
  useLayoutEffect(() => {
    if (embedded) return;

    document.documentElement.classList.add('naturecargo-document');
    document.body.classList.add('naturecargo-document-body');

    return () => {
      document.documentElement.classList.remove('naturecargo-document');
      document.body.classList.remove('naturecargo-document-body');
    };
  }, [embedded]);

  return <NatureCargo embedded={embedded} />;
}
