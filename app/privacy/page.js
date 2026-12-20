import '../ng-ui.css'

export const metadata = {
  title: 'Privacy Policy: Nihon GO! World app',
  description: 'How the Nihon GO! World app and app.nihongo-world.com handle your data.',
}

const S = ({ h, children }) => (
  <section style={{ margin: '0 0 22px' }}>
    <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>{h}</h2>
    {children}
  </section>
)

export default function Privacy() {
  return (
    <div className="ng">
      <div className="ng-wrap ng-app" style={{ maxWidth: 760, lineHeight: 1.7 }}>
        <div className="ng-bar"><h1 className="ng-title">Privacy Policy<span>Nihon GO! World app and app.nihongo-world.com</span></h1></div>
        <div className="ng-panel">
          <p className="hint" style={{ marginTop: 0 }}>Last updated: 19 December 2026</p>

          <S h="Who we are">
            <p>The Nihon GO! World app (Android) and the learning platform at app.nihongo-world.com are run by
              A-Digital Works Ltd, Suite Ra01, 195-197 Wood Street, London, England, E17 3NU, a company registered in England and Wales.
              A-Digital Works Ltd is the data controller under the UK GDPR and the Data Protection Act 2018.
              Contact: info@nihongolondon.com.</p>
            <p>This page covers the app and the learning platform. Our website nihongo-world.com has its own
              policy at <a href="https://nihongo-world.com/privacy-policy/">nihongo-world.com/privacy-policy</a>.</p>
          </S>

          <S h="What we collect">
            <ul>
              <li><b>Account details:</b> your email address and, if you give it, your name.</li>
              <li><b>Study records:</b> stories you read, mini test and mock test scores, your review list, the words you add, how well you know each word, and the days you studied.</li>
              <li><b>Purchases:</b> if you buy the Reader Pass or a mock test pack, we keep the product, its status and dates. Payments in the Android app are handled by Google Play and on the web by Stripe. We never see or store your card details.</li>
              <li><b>Photos you choose to scan:</b> when you use &ldquo;From a photo&rdquo; to add words, the photo is sent to read the words on it. We do not keep the photo.</li>
              <li><b>Lesson information:</b> if you take lessons with Nihon GO! London, your bookings and the words your teacher sends you.</li>
              <li><b>Basic technical data:</b> our hosting providers keep standard server logs (such as IP address and time of request) for security.</li>
            </ul>
            <p>We do not use advertising, and we do not sell your data.</p>
          </S>

          <S h="How we use it">
            <ul>
              <li>To run your account and show your progress, review list and word quizzes.</li>
              <li>To fill in readings and meanings for words you add, read words from a photo you choose, and make the audio for words.</li>
              <li>To check and unlock purchases.</li>
              <li>To send emails you need: sign-in links, password resets, and words from your teacher. School news is sent only to our lesson students and you can ask us to stop at any time.</li>
              <li>Study reminders are set on your own phone and are not sent from our servers. You can turn them off in the app.</li>
            </ul>
            <p>Legal bases: performance of our contract with you (your account and purchases), legitimate interests (keeping the service secure and improving it), and legal obligation (tax and accounting records).</p>
          </S>

          <S h="Who processes data for us">
            <ul>
              <li>Supabase: database and sign-in (servers in London, UK).</li>
              <li>Vercel: hosting of the learning platform.</li>
              <li>OpenAI: filling in word readings and meanings, reading words from photos, and making word audio. Only the words or the photo you send are shared, not your account details. OpenAI does not use this data to train its models.</li>
              <li>Google Play: in-app purchases on Android.</li>
              <li>Stripe: payments on the web.</li>
              <li>Resend: sending emails.</li>
            </ul>
            <p>Some of these providers may process data outside the UK. Where they do, appropriate safeguards such as Standard Contractual Clauses or adequacy decisions are in place.</p>
          </S>

          <S h="How long we keep it">
            <p>Your account and study records are kept until you delete your account. Payment records are kept for 6 years, as UK tax law requires. Server logs are kept for a short time only.</p>
          </S>

          <S h="Deleting your account">
            <p>Sign in and go to <a href="/account">app.nihongo-world.com/account</a>, then press Delete my account.
              This deletes your account, study records, review list, words and class membership straight away.
              If you cannot sign in, email info@nihongolondon.com from the address you signed up with and we will delete it within 30 days.
              A Reader Pass bought on Google Play must be cancelled in your Google Play account.</p>
          </S>

          <S h="Your rights">
            <p>You can ask to see, correct, export or delete your data, and you can object to or restrict how we use it.
              Email info@nihongolondon.com and we will reply within 30 days. You can also complain to the Information Commissioner&rsquo;s Office at ico.org.uk.</p>
          </S>

          <S h="Children">
            <p>The app is not directed at children under 16. We do not knowingly collect data from children under 16 without parental consent.</p>
          </S>

          <S h="Changes">
            <p>If we change this policy, we will update this page and the date at the top.</p>
          </S>
        </div>
      </div>
    </div>
  )
}
