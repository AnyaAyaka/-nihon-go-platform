import AppTabs from '../my/AppTabs'
import '../my/app-look.css'

export default function AccountLayout({ children }) {
  return (
    <>
      <div className="ng-shell">{children}</div>
      <AppTabs />
    </>
  )
}
