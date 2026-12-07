import OjlcTest from '../prototype/test'

export const metadata = {
  title: 'OJLC practice | Nihon GO! World',
  description: 'Try one question of each type in the Online Japanese Language Certificate. Free, about 5 minutes, nothing is saved.',
  robots: { index: false, follow: false }
}

export default function OjlcPracticePage() {
  return <OjlcTest mode="practice" />
}
