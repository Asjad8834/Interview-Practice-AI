
import { useAuth } from "../hooks/useAuth";
import { Navigate } from "react-router";
import AuthLoader from "./AuthLoader";

const Protected = ({ children }) => {
  const { loading, user } = useAuth();

  if (loading) {
    return <AuthLoader />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
};

export default Protected;
