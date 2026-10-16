import { CATALOG } from '@/lib/catalog';
import { RECORD_COUNT } from '@/lib/data/cases';
import Yusr from '@/components/Yusr';

export default function Page() {
  return <Yusr catalogCount={CATALOG.count} recordCount={RECORD_COUNT} />;
}
