import { Link } from 'react-router-dom'

export function SignInLink({ className }: { className?: string }) {
  return <Link to="/login" className={className}>Sign in</Link>
}

export function GetStartedLink({ className }: { className?: string }) {
  return <Link to="/register" className={className}>Get started <span aria-hidden>→</span></Link>
}
