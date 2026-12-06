import { Link } from 'react-router';
import { Empty } from '../components/ui';

export default function NotFound() {
  return (
    <div className="wrap page">
      <div className="panel"><Empty icon="key" title="This page does not exist" text="The link may be old or mistyped.">
        <div className="row" style={{ justifyContent: 'center' }}><Link to="/" className="btn btn-primary">Go home</Link><Link to="/search" className="btn btn-ghost">Find a stay</Link></div>
      </Empty></div>
    </div>
  );
}
