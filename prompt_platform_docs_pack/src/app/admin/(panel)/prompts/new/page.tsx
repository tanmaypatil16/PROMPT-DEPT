import { PromptForm } from "@/components/admin/prompt-form";
import styles from "../../../admin.module.css";
export default function NewPromptPage() {
  return <><div className={styles.pageHeading}><div><span className={styles.eyebrow}>ADD TO THE COLLECTION</span><h1>Share a new starting point.</h1><p>A useful prompt, a little context, and a preview of what is possible.</p></div></div><PromptForm /></>;
}
