import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, of, tap, catchError } from 'rxjs';
import { Router } from '@angular/router';
import { environment } from '../../environments/environment';

@Injectable({
    providedIn: 'root'
})
export class AuthService {
    private baseUrl = environment.apiUrl;
    private currentUserKey = 'currentUser';

    constructor(private http: HttpClient, private router: Router) { }

    login(credentials: any): Observable<any> {
        const headers = new HttpHeaders({
            'Authorization': 'Basic ' + btoa(credentials.username + ':' + credentials.password)
        });

        return this.http.get<any>(`${this.baseUrl}/auth/login`, { headers }).pipe(
            tap(user => {
                // Store user details and basic auth header for future requests - SESSION ONLY
                user.authHeader = 'Basic ' + btoa(credentials.username + ':' + credentials.password);
                sessionStorage.setItem(this.currentUserKey, JSON.stringify(user));
            })
        );
    }

    logout() {
        sessionStorage.removeItem(this.currentUserKey);
        this.router.navigate(['/login']);
    }

    getCurrentUser() {
        const userStr = sessionStorage.getItem(this.currentUserKey);
        return userStr ? JSON.parse(userStr) : null;
    }

    refreshCurrentUser(): Observable<any> {
        const current = this.getCurrentUser();
        if (!current || !current.authHeader) {
            return of(null);
        }
        const headers = new HttpHeaders({ 'Authorization': current.authHeader });
        return this.http.get<any>(`${this.baseUrl}/auth/login`, { headers }).pipe(
            tap(freshUser => {
                if (freshUser) {
                    const updated = { ...freshUser, authHeader: current.authHeader };
                    sessionStorage.setItem(this.currentUserKey, JSON.stringify(updated));
                }
            }),
            catchError(() => of(current))
        );
    }

    isLoggedIn(): boolean {
        return !!this.getCurrentUser();
    }

    isPosp(): boolean {
        const user = this.getCurrentUser();
        if (!user || !user.role) return false;
        return user.role.toUpperCase().replace('ROLE_', '') === 'POSP';
    }

    isAdmin(): boolean {
        const user = this.getCurrentUser();
        if (!user || !user.role) return false;
        return user.role.toUpperCase().replace('ROLE_', '') === 'ADMIN';
    }

    hasRole(role: string): boolean {
        const user = this.getCurrentUser();
        if (!user || !user.role) return false;
        const uRole = user.role.toUpperCase().replace('ROLE_', '');
        const target = role.toUpperCase().replace('ROLE_', '');
        return uRole === target;
    }

    getAuthHeaders(): HttpHeaders {
        const user = this.getCurrentUser();
        return user ? new HttpHeaders({ 'Authorization': user.authHeader }) : new HttpHeaders();
    }

    createUser(user: any): Observable<any> {
        return this.http.post<any>(`${this.baseUrl}/admin/users`, user, { headers: this.getAuthHeaders() });
    }
    getUsers(): Observable<any[]> {
        return this.http.get<any[]>(`${this.baseUrl}/admin/users`, { headers: this.getAuthHeaders() });
    }
    deleteUser(id: number): Observable<any> {
        return this.http.delete(`${this.baseUrl}/admin/users/${id}`, { headers: this.getAuthHeaders() });
    }
    hardDeleteUser(id: number): Observable<any> {
        return this.http.delete(`${this.baseUrl}/admin/users/${id}/hard`, { headers: this.getAuthHeaders() });
    }

    updateUser(id: number, payload: any): Observable<any> {
        return this.http.put(`${this.baseUrl}/admin/users/${id}`, payload, { headers: this.getAuthHeaders() });
    }
}
