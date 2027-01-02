import type { Metadata } from "next";
import { pageMetadata } from "@/components/site/metadata";
import { DocPage } from "@/components/site/DocPage";
import { BRAND, CONTACT_EMAIL, UPDATED } from "@/components/site/config";

export const metadata: Metadata = pageMetadata({
  path: "/data-deletion",
  title: "Data deletion",
  description: `How to disconnect Facebook or Instagram from ${BRAND} and have your data deleted.`,
});

export default function DataDeletion() {
  return (
    <DocPage path="/data-deletion" title="Data deletion" lead={`Last updated ${UPDATED}. How to disconnect Facebook or Instagram from ${BRAND} and have your data deleted.`} cta={false}>
      <h2>Disconnect Facebook from {BRAND}</h2>
      <p>If a business connected its Facebook Page to {BRAND}, its team can remove the connection at any time:</p>
      <ol>
        <li>Sign in to {BRAND} and open <strong>Integrations</strong>.</li>
        <li>In the Facebook and Instagram lead ads section, choose <strong>Disconnect</strong> next to the Page. We immediately stop receiving leads from it and delete our stored access token for that Page.</li>
        <li>In Facebook, open <strong>Settings and privacy, Settings, Apps and websites</strong> (or Business integrations) and remove {BRAND} to revoke access from Facebook&rsquo;s side.</li>
      </ol>

      <h2>Delete the leads that came from Facebook</h2>
      <p>Leads that were already received stay in the business&rsquo;s {BRAND} account until the business deletes them. To have a person&rsquo;s details deleted, a business can delete the lead from its Leads page, or you can contact us and we will delete it.</p>

      <h2>Ask us to delete your data</h2>
      <p>{CONTACT_EMAIL ? <>Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></> : <>Send a message through the <a href="/#demo">demo form</a></>} with the subject &ldquo;Data deletion&rdquo; and the business name, the Facebook Page name, or the phone number you gave in a lead form. We will confirm by reply and delete the matching data within 30 days, unless the law requires us to keep a record.</p>
    </DocPage>
  );
}
