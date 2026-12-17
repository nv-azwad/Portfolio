import { useId, useState, type ChangeEvent, type FormEvent } from "react";
import { SITE } from "@/config/site";

/** The site's existing Formspree form (a public form id, not a secret). */
const FORM_ENDPOINT = "https://formspree.io/f/xykkevna";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Field = "name" | "email" | "message";
type Values = Record<Field, string>;
type Errors = Partial<Record<Field, string>>;
type Status = "idle" | "sending" | "sent" | "failed";

const EMPTY: Values = { name: "", email: "", message: "" };

function validate(values: Values): Errors {
  const errors: Errors = {};
  if (!values.name.trim()) errors.name = "Please enter your name.";
  if (!EMAIL_PATTERN.test(values.email.trim())) errors.email = "Please enter a valid email address.";
  if (!values.message.trim()) errors.message = "Please write a message.";
  return errors;
}

export function ContactForm() {
  const id = useId();
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>("idle");

  const onChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const field = event.target.name as Field;
    setValues((current) => ({ ...current, [field]: event.target.value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    const firstInvalid = (Object.keys(found) as Field[])[0];
    if (firstInvalid) {
      document.getElementById(`${id}-${firstInvalid}`)?.focus();
      return;
    }
    // A hidden field people never see; a bot that fills it is quietly ignored.
    const trap = new FormData(event.currentTarget).get("_gotcha");
    if (trap) return;

    setStatus("sending");
    try {
      const response = await fetch(FORM_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ name: values.name.trim(), email: values.email.trim(), message: values.message.trim() }),
      });
      if (!response.ok) throw new Error(`Form service answered ${response.status}`);
      setStatus("sent");
      setValues(EMPTY);
    } catch {
      setStatus("failed");
    }
  };

  const field = (name: Field, label: string, input: JSX.Element) => (
    <div className="form-field" data-invalid={errors[name] ? true : undefined}>
      <label htmlFor={`${id}-${name}`}>{label}</label>
      {input}
      {errors[name] && (
        <p id={`${id}-${name}-error`} className="form-field__error">
          {errors[name]}
        </p>
      )}
    </div>
  );
  const describedBy = (name: Field) => (errors[name] ? `${id}-${name}-error` : undefined);

  if (status === "sent") {
    return (
      <div className="contact-form contact-form--sent" role="status">
        <p className="contact-form__done">Thanks, your message is on its way.</p>
        <p>I&rsquo;ll reply to the email address you gave as soon as I can.</p>
        <button type="button" className="button button--secondary" onClick={() => setStatus("idle")}>
          Send another message
        </button>
      </div>
    );
  }

  return (
    // action and method let the form post straight to Formspree when scripting is off.
    <form
      className="contact-form"
      action={FORM_ENDPOINT}
      method="POST"
      noValidate
      onSubmit={onSubmit}
      aria-describedby={`${id}-status`}
    >
      {field(
        "name",
        "Name",
        <input
          id={`${id}-name`}
          name="name"
          type="text"
          autoComplete="name"
          value={values.name}
          onChange={onChange}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={describedBy("name")}
        />,
      )}
      {field(
        "email",
        "Email",
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={values.email}
          onChange={onChange}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={describedBy("email")}
        />,
      )}
      {field(
        "message",
        "Message",
        <textarea
          id={`${id}-message`}
          name="message"
          rows={5}
          value={values.message}
          onChange={onChange}
          aria-invalid={errors.message ? true : undefined}
          aria-describedby={describedBy("message")}
        />,
      )}
      <div className="contact-form__trap" aria-hidden="true">
        <label htmlFor={`${id}-gotcha`}>Leave this empty</label>
        <input id={`${id}-gotcha`} name="_gotcha" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <button type="submit" className="button contact-form__submit" disabled={status === "sending"}>
        {status === "sending" ? "Sending…" : "Send message"}
      </button>
      <p id={`${id}-status`} className="contact-form__status" role="status">
        {status === "failed" && (
          <>
            Your message didn&rsquo;t send. Please try again, or email me at{" "}
            <a className="text-link" href={`mailto:${SITE.email}`}>
              {SITE.email}
            </a>
            .
          </>
        )}
      </p>
    </form>
  );
}
