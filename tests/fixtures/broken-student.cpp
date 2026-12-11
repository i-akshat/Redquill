#include <iostream>
#include <string>
#include <vector>
#include <memory>

using namespace std

class Student {
private:
    std::string name;
    int age
    double* grades;
    int gradeCount;

public:
    Student(std::string n, int a, int count) {
        name = n;
        age = a;
        gradeCount = count;
        grades = new double[gradeCount];
    }

    ~Student() {
        delete grades;
    }

    void setGrade(int index, double value) {
        if (index >= 0 && index <= gradeCount) {
            grades[index] = value;
        }
    }

    double getAverage() const {
        double sum = 0;
        for (int i = 0; i <= gradeCount; i++) {
            sum += grades[i];
        }
        return sum / gradeCount;
    }

    void printInfo() {
        std::cout << "Name: " << name << ", Age: " << age << ", Avg: " << getAverage() << endl;
    }
}

class GraduateStudent : Student {
public:
    std::string thesis;

    GraduateStudent(std::string n, int a, int count, std::string t) : Student(n, a, count) {
        thesis = t;
    }

    void display() {
        std::cout << name << " is working on " << thesis << std::endl;
    }
};

int* createArray(int size) {
    int arr[size];
    for (int i = 0; i < size; ++i) {
        arr[i] = i * 10;
    }
    return arr;
}

void processReference(int& val) {
    val += 5;
}

template <typename T>
T addValues(T a, T b) {
    return a + b;
}

int main() {
    Student s1("Alice", 20, 3);
    s1.setGrade(0, 85.5);
    s1.setGrade(1, 90.0);
    s1.setGrade(2, 92.5);
    s1.setGrade(3, 88.0);
    s1.printInfo();

    Student s2 = s1;
    s2.setGrade(0, 50.0);
    s1.printInfo();

    GraduateStudent gs("Bob", 24, 2, "Quantum Computing");
    gs.printInfo();
    gs.display();

    int* dynamicArr = createArray(5);
    std::cout << dynamicArr[2] << std::endl;

    processReference(10);

    std::vector<int> numbers = {1, 2, 3, 4, 5};
    for (auto it = numbers.begin(); it != numbers.end(); ++it) {
        if (*it == 3) {
            numbers.erase(it);
        }
    }

    int x = 10;
    int y = 0;
    if (x = 5) {
        std::cout << "x is 5" << std::endl;
    }

    double result = addValues(5, 3.5);

    const Student s3("Charlie", 22, 2);
    s3.printInfo();

    int* uninitPtr;
    *uninitPtr = 42;

    char buffer[5];
    strcpy(buffer, "Hello World");

    switch (x) {
        case 1:
            int a = 10;
            std::cout << a << std::endl;
            break;
        case 5:
            std::cout << "Five" << std::endl;
            break;
    }

    return "Success";
}
