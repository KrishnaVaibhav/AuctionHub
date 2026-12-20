import type { ReactNode } from "react";
import { Link } from "react-router";
import { usePageTitle } from "../lib/usePageTitle";
import { t } from "../lib/i18n";
import { Masthead } from "../components/Masthead";
import { LEGAL, legalValue } from "../lib/legal";

function Doc({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
    <div className="read-progress" aria-hidden="true" />
    <Masthead eyebrow={`Last updated ${LEGAL.updated}`} title={title} />
    <article className="card enter mx-auto mt-10 max-w-2xl space-y-4 p-6 text-[15px] leading-7 text-stone-700 sm:p-10 [&_a]:font-medium [&_a]:text-brand-700 [&_a]:underline-offset-2 hover:[&_a]:underline [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-bold [&_h2]:tracking-tight [&_h2]:text-stone-900 [&_li]:ml-5 [&_li]:list-disc [&_li]:marker:text-stone-400">
      {children}
    </article>
    </>
  );
}

const SupportLink = () => (
  <Link viewTransition className="underline" to="/support">
    the support form
  </Link>
);

/** Operator and Grievance Officer (IT Rules 2021; DPDP Act 2023). Values live in lib/legal.ts. */
function Grievance() {
  return (
    <>
      <h2 id="grievance">Who runs AuctionHub, and complaints</h2>
      <p>
        AuctionHub is operated by <strong>{legalValue(LEGAL.operator)}</strong>, {legalValue(LEGAL.address)}.
      </p>
      <p>
        <strong>Grievance Officer:</strong> {legalValue(LEGAL.grievanceOfficer)}, email{" "}
        {LEGAL.grievanceEmail ? <a href={`mailto:${LEGAL.grievanceEmail}`}>{LEGAL.grievanceEmail}</a> : legalValue("")}. You can also use{" "}
        <SupportLink />.
      </p>
      <p>
        Complaints about content, accounts, your personal data or these terms are acknowledged within 24 hours and resolved within 15
        days. Content that is clearly unlawful, sexual content involving a person without consent, or impersonation is removed within
        the time the law sets after we are told about it.
      </p>
    </>
  );
}

export function Privacy() {
  usePageTitle(t("Privacy"));
  return (
    <Doc title="Privacy Policy">
      <p>
        AuctionHub ("we", "the app") lets people host and join live auctions. This policy explains what data we collect, why, and the
        choices you have. It is written for users in India and follows the Digital Personal Data Protection Act, 2023.
      </p>

      <h2>Who can use AuctionHub</h2>
      <p>
        You must be {LEGAL.minAge} or older. We do not knowingly collect data from anyone younger; if we learn an account belongs to
        someone under {LEGAL.minAge}, we delete it.
      </p>

      <h2>Data we collect</h2>
      <ul>
        <li>Account data: your email address, plus your name and profile picture if you sign in with Google.</li>
        <li>Profile data you choose to add: display name, username, avatar.</li>
        <li>Optional contact details you choose to add: phone number and a short note.</li>
        <li>Auction activity: auctions and lots you create, bids you place, league teams you create, chat and deal-chat messages you send, ratings you give.</li>
        <li>Media you upload: photos, videos, cover images.</li>
        <li>Your consent: the date you agreed to these terms and which version, recorded when you create an account.</li>
        <li>Technical data: standard server logs (IP address, browser type), kept by our hosting providers.</li>
        <li>
          Error reports: if the app crashes, a technical report (page, browser, error message) is sent to Sentry, our error
          monitoring service. It contains no account details, IP address or cookies.
        </li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To sign you in and keep you signed in.</li>
        <li>To run auctions: show bids, decide winners, show chat and media to other participants.</li>
        <li>To send the notifications you turn on (outbid, lot closing, won).</li>
        <li>To prevent abuse and fraud, such as rate limits, mutes and bans, and to answer complaints.</li>
        <li>To meet legal duties, such as answering lawful requests from authorities.</li>
      </ul>
      <p>We do not sell your data, and we do not use it for advertising.</p>

      <h2>What other users can see</h2>
      <p>
        Your display name, avatar, bids, league team, chat messages and uploaded media are visible to other users of the auction. We
        never use your email or Google name to create your public profile. Your auto-bid maximums are never shown.
      </p>
      <p>
        Your email, phone and note are <strong>private by default</strong>. They are shared only if you turn on "Share my contact
        details after a sale" in your account, and then only with the other side of a completed sale (the host of a lot you won, or
        the winner of a lot you sold). Deal-chat messages are visible only to that host and winner.
      </p>
      <p>
        <strong>Platform administrators</strong> (the operator of AuctionHub) can access all data on the service, including private
        auctions, contact details and deal-chat messages, to keep the platform safe, investigate abuse and fraud, provide support and
        comply with the law. Administrator actions such as bans and auction removals are recorded in an audit log.
      </p>

      <h2>Google sign-in</h2>
      <p>
        If you sign in with Google, we receive your name, email address and profile picture. We use them only to create and show
        your account. Our use of Google data follows the Google API Services User Data Policy, including its Limited Use
        requirements.
      </p>

      <h2>Service providers</h2>
      <ul>
        <li>Supabase: database, authentication, file storage (servers in Mumbai, India).</li>
        <li>Cloudflare: website hosting and delivery.</li>
        <li>Sentry: error reports (no account details).</li>
        <li>Google: optional sign-in.</li>
        <li>YouTube / Twitch: if a host embeds a live stream, those players follow their own privacy policies.</li>
      </ul>
      <p>Some of these providers may process data outside India, under their own safeguards.</p>

      <h2>Retention and deletion</h2>
      <p>We automatically delete data we no longer need:</p>
      <ul>
        <li>Chat messages removed by a moderator: after 1 day.</li>
        <li>Auction chat: 30 days after the auction ends.</li>
        <li>Auto-bid maximums: 7 days after a lot closes.</li>
        <li>Full bid history: 90 days after the auction ends (only each lot's final bid is kept).</li>
        <li>Deal-chat messages: 180 days after the sale.</li>
        <li>Cancelled auctions: 30 days after cancellation. Empty drafts: after 30 days without changes.</li>
        <li>Uploaded files that are no longer used (deleted auctions, replaced photos): within a few days.</li>
      </ul>
      <p>Hosts can delete their draft, ended or cancelled auctions at any time, which removes the auction's lots, bids, chat and files.</p>
      <p>We keep the rest of your data while your account exists.</p>

      <h2>Your rights</h2>
      <ul>
        <li>
          <strong>See and download your data:</strong> Account, then "Download my data".
        </li>
        <li>
          <strong>Correct it:</strong> edit your profile and contact details in Account at any time.
        </li>
        <li>
          <strong>Delete your account:</strong> Account, then "Delete my account". Your profile, contact details, messages, watchlist
          and notifications are deleted. Bids, sales and ratings stay for the other people involved, shown as "Deleted user", where
          they are needed to settle sales and disputes.
        </li>
        <li>
          <strong>Withdraw consent</strong> by deleting your account; turn off notifications in your browser or in the app.
        </li>
        <li>
          <strong>Complain</strong> to our Grievance Officer (below). If you are not satisfied, you may complain to the Data Protection
          Board of India.
        </li>
      </ul>

      <h2>Storage in your browser</h2>
      <p>
        We use your browser's local storage and session storage only for things the app needs: keeping you signed in, your theme and
        language, an invite code when you arrive through an invite link, and unsaved lot drafts while you edit. We do not use tracking
        or advertising cookies.
      </p>

      <h2>Security</h2>
      <p>
        Data travels over HTTPS, access is limited by database rules per user, and backups are encrypted. No system is perfectly
        secure; if a breach affects your personal data, we will tell you and the authorities as the law requires.
      </p>

      <h2>Changes</h2>
      <p>We will update this page if this policy changes, and show the new date at the top. For major changes we will tell you in the app.</p>

      <Grievance />
    </Doc>
  );
}

export function Terms() {
  usePageTitle(t("Terms"));
  return (
    <Doc title="Terms of Service">
      <p>
        These terms are an agreement between you and the operator of AuctionHub (named at the end). By creating an account or using
        AuctionHub you agree to them and to the <Link to="/privacy">Privacy Policy</Link>.
      </p>

      <h2>Who can use AuctionHub</h2>
      <p>
        You must be {LEGAL.minAge} or older and able to enter a binding contract under Indian law. One person, one account. Give
        accurate information and keep your password safe: you are responsible for everything done with your account.
      </p>

      <h2>What AuctionHub is</h2>
      <p>
        AuctionHub is a platform where hosts run auctions and bidders bid. We are not the seller or the buyer, we do not own or check
        the items, and we are not a party to the sale. <strong>AuctionHub does not process payments.</strong> Payment, delivery,
        returns and refunds are arranged directly between host and buyer.
      </p>

      <h2>Bids are binding</h2>
      <p>
        A bid is an offer to buy at that price. If you win a lot, you agree to complete the purchase with the host on the terms they
        stated. Auto-bids count as your bids. Hosts must honour a sale to the winning bidder.
      </p>

      <h2>Hosts</h2>
      <ul>
        <li>Describe lots honestly, with real photos, and only sell items you own or have the right to sell.</li>
        <li>State your terms (payment, delivery, returns) in the auction description before it goes live.</li>
        <li>Follow the laws that apply to your sale, including consumer and tax law.</li>
        <li>No shill bidding: do not bid on your own lots or ask others to raise the price for you.</li>
      </ul>

      <h2>Items you may not list</h2>
      <ul>
        <li>Anything illegal to sell or own in India, stolen goods, or counterfeit and replica branded goods.</li>
        <li>Weapons, ammunition and explosives; drugs, medicines and controlled substances; alcohol and tobacco.</li>
        <li>Wildlife and wildlife products (ivory, skins, protected species), and human remains.</li>
        <li>Adult content, hateful material, personal data, accounts, or anything that infringes someone else's rights.</li>
        <li>Lottery tickets, gambling, financial products, cryptocurrency or anything sold as an investment.</li>
      </ul>

      <h2>Team leagues and games</h2>
      <p>
        League purses, points, XP, badges, bingo, price guesses and predictions are for fun only. They have no cash value, cannot be
        bought, sold or exchanged for money, and are not gambling or betting. Leagues that use the names of real players or teams are
        run by their hosts as private fan activities and are not connected to or endorsed by any league, team or player.
      </p>

      <h2>Conduct</h2>
      <p>
        No harassment, hate, threats, spam, scams, impersonation or abusive content in chat or listings. Hosts and moderators may
        remove messages and mute users. Do not interfere with the service, scrape it, or get around bans and limits.
      </p>

      <h2>Your content</h2>
      <p>
        You keep ownership of what you upload. You let us store, show and resize it to run the service, for as long as it is on
        AuctionHub. You confirm you have the right to upload it.
      </p>
      <p>
        <strong>Copyright and other complaints:</strong> if content on AuctionHub infringes your rights, write to the Grievance
        Officer with a link to it, what it infringes, and your contact details. We will review it and remove it where appropriate.
      </p>

      <h2>Suspension and ending</h2>
      <p>
        You can delete your account at any time from Account. We may remove content, end auctions, or suspend or close accounts that
        break these terms or the law, or put other users at risk. Sales already completed stay binding.
      </p>

      <h2>No warranty</h2>
      <p>
        The service is provided "as is" and "as available". We do not promise it will always be online or free of errors, or that
        listings, hosts or bidders are genuine.
      </p>

      <h2>Limits of our liability</h2>
      <p>
        To the extent the law allows, we are not liable for items, payments, deliveries or disputes between users, or for indirect
        losses (lost profits, lost data, lost opportunities). Where we are liable, our total liability to you is limited to
        ₹1,000. Nothing here limits liability that cannot be limited by law.
      </p>
      <p>
        You agree to cover our costs if a claim is brought against us because of your listings, your sales, your content or your
        breach of these terms.
      </p>

      <h2>Law and disputes</h2>
      <p>
        These terms are governed by the laws of India. Disputes go to the courts of {legalValue(LEGAL.jurisdiction)}. Please write to
        the Grievance Officer first; most problems can be solved that way.
      </p>

      <h2>Changes</h2>
      <p>
        We may update these terms. The date at the top shows the latest version; for major changes we will tell you in the app.
        Continuing to use AuctionHub after a change means you accept it.
      </p>

      <Grievance />
    </Doc>
  );
}
