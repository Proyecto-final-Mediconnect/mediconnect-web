import { Link } from 'react-router-dom';
import { AuthLayout } from '../features/auth/components/AuthLayout';
import { ForgotPasswordForm } from '../features/auth/components/ForgotPasswordForm';
import { usePageTitle } from '../shared/hooks/usePageTitle';

export function ForgotPasswordPage() {
  // ENG-303: la pestaña dice dónde está, no solo «MediConnect».
  usePageTitle('Recuperar la contraseña');
  return (
    <AuthLayout
      eyebrow="Recuperar contraseña"
      title="¿Olvidaste tu contraseña?"
      subtitle="Escribí el email de tu cuenta y te mandamos un enlace para elegir una nueva."
      footer={
        <p>
          ¿Te acordaste?{' '}
          <Link
            to="/ingresar"
            className="font-semibold text-brand-hover underline-offset-2 hover:underline"
          >
            Ingresar
          </Link>
        </p>
      }
    >
      <ForgotPasswordForm />
    </AuthLayout>
  );
}
