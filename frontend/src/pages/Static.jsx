import { Link } from 'react-router-dom';
import { PageHeader } from '../components/ui';

export function About() {
  return (
    <>
      <PageHeader title="About Tripora" subtitle="Explore the World. Create Memories." />
      <div className="container-x max-w-4xl space-y-6 py-12 text-slate-600">
        <p>Tripora is a modern tours and travels company that designs unforgettable journeys across India and international favourites like Bali. From beach escapes in Goa to the snow-capped valleys of Kashmir, every package is planned day by day, with clear inclusions and honest pricing.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {[['6+', 'Signature destinations'], ['24/7', 'Customer support'], ['100%', 'Transparent pricing']].map(([n, l]) => (
            <div key={l} className="card p-6 text-center"><p className="text-3xl font-extrabold text-brand-700">{n}</p><p className="text-sm text-slate-500">{l}</p></div>
          ))}
        </div>
        <p>Our booking platform is built on AWS serverless services, so it stays fast and secure whether one traveller or thousands are booking. Payments are verified on the server and cancellations follow a clear, tiered refund policy calculated automatically.</p>
        <Link to="/packages" className="btn-primary">Browse packages</Link>
      </div>
    </>
  );
}

export function Contact() {
  const send = (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const subject = encodeURIComponent(`Tripora enquiry from ${f.get('name')}`);
    const body = encodeURIComponent(`${f.get('message')}\n\nName: ${f.get('name')}\nEmail: ${f.get('email')}`);
    window.location.href = `mailto:support@tripora.example?subject=${subject}&body=${body}`;
  };
  return (
    <>
      <PageHeader title="Contact Us" subtitle="We usually reply within a few hours." />
      <div className="container-x grid gap-8 py-12 lg:grid-cols-2">
        <div className="card space-y-4 p-6">
          <h2 className="text-xl font-semibold">Get in touch</h2>
          <p>📍 Hitech City, Hyderabad, Telangana, India</p>
          <p>📞 +91 98765 43210</p>
          <p>✉️ support@tripora.example</p>
          <p>🕒 Phone and chat support: 24/7</p>
        </div>
        <form onSubmit={send} className="card space-y-4 p-6">
          <h2 className="text-xl font-semibold">Send a message</h2>
          <label className="block"><span className="label">Your name</span><input name="name" required className="input" /></label>
          <label className="block"><span className="label">Email</span><input name="email" type="email" required className="input" /></label>
          <label className="block"><span className="label">Message</span><textarea name="message" rows="4" required className="input" /></label>
          <button className="btn-primary" type="submit">Send via email app</button>
          <p className="text-xs text-slate-400">This opens your email app with the message ready to send.</p>
        </form>
      </div>
    </>
  );
}

const Doc = ({ title, children }) => (
  <>
    <PageHeader title={title} />
    <div className="container-x max-w-3xl space-y-4 py-12 text-slate-600">{children}</div>
  </>
);

export const Privacy = () => (
  <Doc title="Privacy Policy">
    <p>We collect the details you give us (name, email, mobile number, trip preferences) to create your account and manage bookings.</p>
    <p>Account sign-in is handled by Amazon Cognito. We never store card numbers, CVV codes or other sensitive payment credentials.</p>
    <p>Your data is used only to provide the service, send booking-related notifications and meet legal obligations. You can update your profile at any time from your dashboard.</p>
    <p>For questions about your data, contact support@tripora.example.</p>
  </Doc>
);

export const Terms = () => (
  <Doc title="Terms and Conditions">
    <p>Bookings are confirmed only after successful payment verification. Package prices are per person and shown in Indian Rupees.</p>
    <p>Cancellations follow the tiered refund policy shown on every package page: 80% refund 10 or more days before travel, a reduced refund 5 to 9 days before, 10% refund 2 to 4 days before and no refund within 1 day of travel. Refunds are processed after administrator approval.</p>
    <p>Travel dates, hotels and activities may change because of weather or safety. In that case we will offer a comparable alternative.</p>
  </Doc>
);

export const NotFound = () => (
  <div className="container-x py-24 text-center">
    <p className="text-6xl font-extrabold text-brand-600">404</p>
    <p className="mt-2 text-slate-600">We could not find that page.</p>
    <Link to="/" className="btn-primary mt-6">Back to home</Link>
  </div>
);
