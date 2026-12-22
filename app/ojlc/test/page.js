import OjlcTest from '../prototype/test'

export const metadata = {
  title: 'OJLC test (free trial) | Nihon GO! World',
  robots: { index: false, follow: false }
}

// 生徒向けの入り口。ログインした生徒は1人1回まで無料で受けられる。講師は何回でも
export default function OjlcTestPage() {
  return <OjlcTest mode="test" />
}
