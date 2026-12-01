import { useContext, useEffect } from "react";
import { AuthContext } from "../auth.context";

import {
    login,
    register,
    logout,
    getMe
} from "../services/auth.api";


export const useAuth = () => {

    const context = useContext(AuthContext);

    if (!context) {
        throw new Error("useAuth must be used within an AuthProvider");
    }

    const {
        user,
        setUser,
        loading,
        setLoading
    } = context;


    // ===============================
    // LOGIN
    // ===============================

    const handleLogin = async ({ email, password }) => {

        setLoading(true);

        try {

            const data = await login({
                email,
                password
            });

            // Store JWT returned by backend
            if (data.token) {
                localStorage.setItem("token", data.token);
            }

            // Store user in React state
            setUser(data.user);

            return true;

        } catch (error) {

            console.error(
                "Login error:",
                error.response?.data || error.message
            );

            setUser(null);

            return false;

        } finally {

            setLoading(false);

        }
    };


    // ===============================
    // REGISTER
    // ===============================

    const handleRegister = async ({
        username,
        email,
        password
    }) => {

        setLoading(true);

        try {

            const data = await register({
                username,
                email,
                password
            });

            // Store JWT returned by backend
            if (data.token) {
                localStorage.setItem("token", data.token);
            }

            // Store user in React state
            setUser(data.user);

            return true;

        } catch (error) {

            console.error(
                "Registration error:",
                error.response?.data || error.message
            );

            setUser(null);

            return false;

        } finally {

            setLoading(false);

        }
    };


    // ===============================
    // LOGOUT
    // ===============================

    const handleLogout = async () => {

        setLoading(true);

        try {

            await logout();

        } catch (error) {

            console.error(
                "Logout error:",
                error.response?.data || error.message
            );

        } finally {

            // Remove JWT from browser
            localStorage.removeItem("token");

            // Clear React authentication state
            setUser(null);

            setLoading(false);
        }
    };


    // ===============================
    // GET CURRENT USER
    // ===============================

    const handleGetMe = async () => {

        setLoading(true);

        try {

            const data = await getMe();

            setUser(data.user);

            return data.user;

        } catch (error) {

            console.error(
                "Get current user error:",
                error.response?.data || error.message
            );

            // Invalid/expired token
            if (error.response?.status === 401) {
                localStorage.removeItem("token");
            }

            setUser(null);

            return null;

        } finally {

            setLoading(false);

        }
    };


    // ===============================
    // RESTORE LOGIN AFTER REFRESH
    // ===============================

    useEffect(() => {

        const getAndSetUser = async () => {

            const token = localStorage.getItem("token");

            // No token means user is not logged in
            if (!token) {

                setUser(null);
                setLoading(false);

                return;
            }

            try {

                const data = await getMe();

                setUser(data.user);

            } catch (error) {

                console.error(
                    "Error restoring user session:",
                    error.response?.data || error.message
                );

                // Token is invalid/expired
                localStorage.removeItem("token");

                setUser(null);

            } finally {

                setLoading(false);
            }
        };


        getAndSetUser();

    }, [setUser, setLoading]);


    return {
        user,
        loading,
        handleLogin,
        handleRegister,
        handleLogout,
        handleGetMe
    };
};