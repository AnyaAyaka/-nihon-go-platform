import AppTabs from './AppTabs'

// 生徒用ページ（/my 以下）の共通の枠：下にタブを出す
export default function MyLayout({ children }) {
  return (
    <>
      {children}
      <AppTabs />
    </>
  )
}
